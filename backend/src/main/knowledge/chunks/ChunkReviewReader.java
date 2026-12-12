package knowledge.chunks;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewSnapshot;
import knowledge.review.ReviewSubjectReader;
import org.springframework.jdbc.core.simple.JdbcClient;
import shared.domain.Instants;

/**
 * Read side of the CHUNK review. The loader writes chunks as DRAFT and nobody authors or submits
 * them, so DRAFT and PENDING_REVIEW both wait in the queue.
 */
class ChunkReviewReader implements ReviewSubjectReader {
  private static final String WAITING = " FROM knowledge.chunks WHERE review_status IN ('DRAFT', 'PENDING_REVIEW')";

  private final JdbcClient jdbc;
  private final ObjectMapper json;

  ChunkReviewReader(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  /** What the expert needs to judge one passage: the text, its source, the original and the warnings. */
  record Content(
      UUID id, UUID articleId, String articleTitle, String articleReviewStatus, String chunkKey,
      String heading, List<String> headingPath, String text, String originalText, String language,
      List<String> scopeTags, List<String> ruleTags, String translationStatus, String sourceUrl,
      String fetchedAt) {}

  @Override
  public ContentType subjectType() {
    return ContentType.CHUNK;
  }

  @Override
  public long pendingCount() {
    return jdbc.sql("SELECT count(*)" + WAITING).query(Long.class).single();
  }

  @Override
  public List<Candidate> pending(int limit, long offset) {
    return jdbc.sql("SELECT id, fetched_at" + WAITING + " ORDER BY fetched_at DESC, id LIMIT ? OFFSET ?")
        .params(limit, offset)
        .query((rs, row) -> new Candidate(ContentType.CHUNK, rs.getObject("id", UUID.class),
            rs.getObject("fetched_at", OffsetDateTime.class).toInstant()))
        .list();
  }

  /** Locks the article before the chunk, in the same order as ChunkReviewRepository. */
  @Override
  public Optional<ReviewSnapshot> find(UUID id, boolean lock) {
    if (lock) {
      jdbc.sql("""
          SELECT id FROM knowledge.articles
          WHERE id = (SELECT article_id FROM knowledge.chunks WHERE id = ?)
          FOR SHARE
          """).param(id).query(UUID.class).optional();
    }
    return jdbc.sql("""
        SELECT (to_jsonb(c) - 'search' || jsonb_build_object(
                  'title', coalesce(nullif(btrim(c.heading), ''), a.title),
                  'source_name', a.source_name,
                  'updated_at', c.fetched_at,
                  'is_synthetic', a.is_synthetic))::text AS stored,
               c.xmin::text AS storage_version,
               c.id, c.article_id, a.title AS article_title, a.review_status AS article_review_status,
               c.chunk_key, c.heading, c.heading_path, c.text, c.original_text, c.language,
               c.scope_tags, c.rule_tags, c.translation_status, c.source_url, c.fetched_at
        FROM knowledge.chunks c JOIN knowledge.articles a ON a.id = c.article_id
        WHERE c.id = ?
        """ + (lock ? " FOR UPDATE OF c" : ""))
        .param(id)
        .query((rs, row) -> snapshot(rs))
        .optional();
  }

  private ReviewSnapshot snapshot(ResultSet rs) throws SQLException {
    Content content = new Content(
        rs.getObject("id", UUID.class), rs.getObject("article_id", UUID.class), rs.getString("article_title"),
        rs.getString("article_review_status"), rs.getString("chunk_key"), rs.getString("heading"),
        strings(rs, "heading_path"), rs.getString("text"), rs.getString("original_text"), rs.getString("language"),
        strings(rs, "scope_tags"), strings(rs, "rule_tags"), rs.getString("translation_status"),
        rs.getString("source_url"), Instants.iso(rs.getObject("fetched_at", OffsetDateTime.class)));
    try {
      return new ReviewSnapshot(
          ContentType.CHUNK, json.readTree(rs.getString("stored")), rs.getString("storage_version"), content);
    } catch (JsonProcessingException error) {
      throw new IllegalStateException("Cannot read stored chunk", error);
    }
  }

  private static List<String> strings(ResultSet rs, String column) throws SQLException {
    Array array = rs.getArray(column);
    return array == null ? List.of() : List.of((String[]) array.getArray());
  }
}
