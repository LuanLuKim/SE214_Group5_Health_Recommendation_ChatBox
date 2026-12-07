package knowledge.review;

import java.time.OffsetDateTime;
import java.util.UUID;
import knowledge.review.ReviewContracts.DecisionInput;
import knowledge.review.ReviewContracts.Event;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import shared.domain.Instants;

/** Append-only review audit, enlisted in the queue's transaction. */
@Repository
@Profile("postgres")
public class ReviewEventRepository {
  private final JdbcClient jdbc;
  public ReviewEventRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

  public Event record(UUID id, DecisionInput input, UUID actor) {
    ReviewSubjectType type = ReviewSubjectType.valueOf(input.subjectType().name());
    return insert(id, type, input.version(), actor, input.decision().name(), input.note());
  }

  public Event recordFeedbackResolution(UUID id, UUID actor, String note) {
    return insert(id, ReviewSubjectType.FEEDBACK, null, actor, "RESOLVED", note);
  }

  private Event insert(UUID id, ReviewSubjectType type, String version, UUID actor, String decision, String note) {
    return jdbc.sql("""
        INSERT INTO knowledge.review_events
          (id, subject_type, subject_id, subject_version, reviewer_id, decision, note)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, created_at
        """).params(UUID.randomUUID(), type.name(), id, version, actor, decision, note)
        .query((rs, row) -> new Event(rs.getObject("id", UUID.class), type, id, version, actor,
            decision, note, Instants.iso(rs.getObject("created_at", OffsetDateTime.class))))
        .single();
  }
}
