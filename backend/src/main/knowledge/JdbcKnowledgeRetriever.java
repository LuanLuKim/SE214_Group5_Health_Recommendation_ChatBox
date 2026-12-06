package knowledge;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import knowledge.api.KnowledgeRetriever;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import shared.domain.Instants;
import shared.domain.SourceReference;

/** M2 → M4 RAG context from V025. Only the RAG corpus is admitted by the M7 loader. */
@Service
@Profile("postgres")
public class JdbcKnowledgeRetriever implements KnowledgeRetriever {
  private static final Pattern NONBLANK = Pattern.compile("(?U)\\S");
  private static final String SEARCH = """
      SELECT c.id, a.id AS article_id, a.title, c.text, a.source_name, c.source_url, a.verified_at
      FROM knowledge.chunks c
      JOIN knowledge.articles a ON a.id = c.article_id
      CROSS JOIN plainto_tsquery('simple', ?) AS q(term)
      WHERE c.search @@ q.term
        AND c.rag_eligible AND c.review_status = 'APPROVED'
        AND a.review_status = 'APPROVED' AND a.verified_at IS NOT NULL AND NOT a.is_synthetic
        AND (c.translation_status IS NULL OR c.translation_status IN ('auto_verified', 'reviewer_corrected'))
        AND NOT (c.scope_tags && ARRAY['foreign_service', 'stale_source']::text[])
        AND char_length(a.title) BETWEEN 1 AND 300 AND btrim(a.title) <> ''
        AND char_length(c.text) BETWEEN 1 AND 10000 AND btrim(c.text) <> ''
        AND btrim(a.source_name) <> ''
      ORDER BY ts_rank_cd(c.search, q.term) DESC, c.id
      LIMIT ? OFFSET ?
      """;

  private final JdbcClient jdbc;

  public JdbcKnowledgeRetriever(JdbcClient jdbc) { this.jdbc = jdbc; }

  @Override
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public List<RetrievedChunk> retrieve(String query, int limit) {
    if (query == null || query.isBlank() || limit <= 0) return List.of();
    int maximum = Math.min(limit, MAX_CHUNKS);
    List<RetrievedChunk> result = new ArrayList<>(maximum);
    long offset = 0;
    while (true) {
      // Validate before counting towards the requested limit; malformed top hits cannot hide valid ones.
      // Bounded batches and a stable snapshot also avoid loading the entire matching corpus into memory.
      List<RetrievedChunk> batch = jdbc.sql(SEARCH).params(query, MAX_CHUNKS, offset)
          .query((rs, row) -> new RetrievedChunk(rs.getString("id"), rs.getString("title"), rs.getString("text"),
              new SourceReference(rs.getString("article_id"), rs.getString("source_name"), rs.getString("source_url"),
                  Instants.iso(rs.getObject("verified_at", OffsetDateTime.class)))))
          .list();
      for (RetrievedChunk chunk : batch) {
        if (!fits(chunk)) continue;
        result.add(chunk);
        if (result.size() == maximum) return List.copyOf(result);
      }
      if (batch.size() < MAX_CHUNKS) return List.copyOf(result);
      offset += batch.size();
    }
  }

  private static boolean fits(RetrievedChunk chunk) {
    return within(chunk.id(), 128) && within(chunk.title(), 300) && within(chunk.text(), 10_000)
        && present(chunk.source().name()) && httpUrl(chunk.source().url());
  }

  private static boolean within(String value, int maximum) {
    // Keep the Java chat boundary's length limits too (UTF-16 for supplementary characters).
    return present(value) && value.length() <= maximum;
  }

  private static boolean present(String value) {
    return value != null && NONBLANK.matcher(value).find();
  }

  private static boolean httpUrl(String value) {
    try {
      URI url = new URI(value);
      return ("http".equals(url.getScheme()) || "https".equals(url.getScheme())) && url.getHost() != null;
    } catch (URISyntaxException error) { return false; }
  }
}
