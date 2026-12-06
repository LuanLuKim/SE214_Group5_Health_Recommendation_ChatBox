package safety;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewSnapshot;
import knowledge.review.ReviewSubjectReader;
import org.springframework.jdbc.core.simple.JdbcClient;

/** M1 supplies its own review snapshots to M2; synthetic rules stay non-reviewable like the handler. */
public class RuleReviewRepository implements ReviewSubjectReader {
  private final JdbcClient jdbc;
  private final RuleRepository repository;
  private final ObjectMapper json;

  public RuleReviewRepository(JdbcClient jdbc, RuleRepository repository, ObjectMapper json) {
    this.jdbc = jdbc;
    this.repository = repository;
    this.json = json;
  }

  @Override public ContentType subjectType() { return ContentType.RULE; }

  @Override public long pendingCount() {
    return jdbc.sql("SELECT count(*) FROM safety.rules WHERE review_status = 'PENDING_REVIEW' AND NOT is_synthetic")
        .query(Long.class).single();
  }

  @Override public List<Candidate> pending(int limit, long offset) {
    return jdbc.sql("""
        SELECT id, updated_at FROM safety.rules WHERE review_status = 'PENDING_REVIEW' AND NOT is_synthetic
        ORDER BY updated_at DESC, id LIMIT ? OFFSET ?
        """).params(limit, offset).query((rs, row) -> new Candidate(ContentType.RULE,
            rs.getObject("id", UUID.class), rs.getObject("updated_at", OffsetDateTime.class).toInstant())).list();
  }

  @Override public Optional<ReviewSnapshot> find(UUID id, boolean lock) {
    return jdbc.sql("""
        SELECT to_jsonb(t)::text AS stored, t.xmin::text AS storage_version FROM safety.rules t
        WHERE id = ? AND NOT is_synthetic
        """ + (lock ? " FOR UPDATE" : "")).param(id).query((rs, row) -> {
          try {
            return new ReviewSnapshot(ContentType.RULE, json.readTree(rs.getString("stored")),
                rs.getString("storage_version"), repository.get(id).orElseThrow());
          } catch (JsonProcessingException error) {
            throw new IllegalStateException("Cannot read stored rule", error);
          }
        }).optional();
  }
}
