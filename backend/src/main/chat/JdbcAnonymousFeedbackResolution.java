package chat;

import chat.api.AnonymousFeedbackResolution;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/** Only M4 writes chat.feedback; the caller owns authorization and its shared review event. */
@Repository
@Profile("postgres")
public class JdbcAnonymousFeedbackResolution implements AnonymousFeedbackResolution {
  private final JdbcClient jdbc;
  public JdbcAnonymousFeedbackResolution(JdbcClient jdbc) { this.jdbc = jdbc; }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public Resolution resolve(UUID id, String actionNote) {
    String state = jdbc.sql("SELECT status FROM chat.feedback WHERE id = ? FOR UPDATE")
        .param(id).query(String.class).optional()
        .orElseThrow(() -> ApiException.notFound("Không tìm thấy phản hồi."));
    if (!"OPEN".equals(state)) {
      throw new ApiException(HttpStatus.CONFLICT, "FEEDBACK_ALREADY_RESOLVED", "Phản hồi đã được xử lý.");
    }
    var feedback = jdbc.sql("""
        UPDATE chat.feedback SET status = 'RESOLVED', resolved_at = now()
        WHERE id = ? AND status = 'OPEN'
        RETURNING id, reason, note, shared_question, shared_answer, status, created_at, resolved_at
        """).param(id).query(JdbcAnonymousFeedbackQuery::map).single();
    return new Resolution(feedback, PiiRedactor.redact(actionNote));
  }
}
