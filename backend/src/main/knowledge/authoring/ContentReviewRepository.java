package knowledge.authoring;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewSnapshot;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewSubjectReader;
import org.springframework.jdbc.core.simple.JdbcClient;

/** M2 reads its article/template storage; no cross-module repository calls. */
public class ContentReviewRepository implements ReviewSubjectReader {
  private final JdbcClient jdbc;
  private final ObjectMapper json;
  private final ContentType type;
  private final String table;

  public ContentReviewRepository(JdbcClient jdbc, ObjectMapper json, ContentType type) {
    if (type != ContentType.ARTICLE && type != ContentType.TEMPLATE) throw new IllegalArgumentException("Not M2 content");
    this.jdbc = jdbc;
    this.json = json;
    this.type = type;
    this.table = type == ContentType.ARTICLE ? "knowledge.articles" : "lifestyle.templates";
  }

  @Override public ContentType subjectType() { return type; }

  @Override public long pendingCount() {
    return jdbc.sql("SELECT count(*) FROM " + table + " WHERE review_status = 'PENDING_REVIEW'")
        .query(Long.class).single();
  }

  @Override public List<Candidate> pending(int limit, long offset) {
    return jdbc.sql("SELECT id, coalesce(submitted_at, updated_at) AS sort_at FROM " + table + """
         WHERE review_status = 'PENDING_REVIEW'
         ORDER BY coalesce(submitted_at, updated_at) DESC, id LIMIT ? OFFSET ?
        """).params(limit, offset).query((rs, row) -> new Candidate(type, rs.getObject("id", UUID.class),
            rs.getObject("sort_at", OffsetDateTime.class).toInstant())).list();
  }

  @Override public Optional<ReviewSnapshot> find(UUID id, boolean lock) {
    return jdbc.sql("SELECT to_jsonb(t)::text AS stored, t.xmin::text AS storage_version FROM " + table
            + " t WHERE id = ?" + (lock ? " FOR UPDATE" : ""))
        .param(id).query((rs, row) -> {
          Object content = type == ContentType.ARTICLE
              ? new ArticleDraftRepository(jdbc).get(id).orElseThrow()
              : new TemplateDraftRepository(jdbc, json).get(id).orElseThrow();
          try {
            return new ReviewSnapshot(type, json.readTree(rs.getString("stored")), rs.getString("storage_version"), content);
          } catch (JsonProcessingException error) {
            throw new IllegalStateException("Cannot read stored content", error);
          }
        }).optional();
  }

  void apply(ReviewDecision decision) {
    boolean approved = decision.outcome() == ReviewDecision.Outcome.APPROVED;
    int changed = jdbc.sql("UPDATE " + table + """
         SET review_status = ?, verified_at = CASE WHEN ? THEN now() ELSE NULL END,
             updated_by = ?, updated_at = now(), revision = revision + 1
         WHERE id = ? AND review_status = 'PENDING_REVIEW'
        """).params(decision.outcome().name(), approved, decision.reviewerId(), decision.subjectId()).update();
    if (changed != 1) throw new IllegalStateException("Expected one pending subject to update");
  }
}
