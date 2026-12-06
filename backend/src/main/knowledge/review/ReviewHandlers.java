package knowledge.review;

import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import shared.web.ApiException;

/**
 * UC-17: the one place the shared review queue (M2) finds the module that owns a subject type. Every
 * {@link ReviewSubjectHandler} bean is collected at start-up; two handlers for the same type stop the start.
 *
 * <p>It opens no transaction. The queue authorizes the reviewer, opens the transaction, inserts the
 * {@code knowledge.review_events} row and then calls {@link #apply} in that same transaction, so the event
 * and the owner's change are saved or rolled back together. Handlers enforce this
 * ({@code Propagation.MANDATORY}).
 *
 * <p>Present in every data mode; with {@code DATA_MODE=mock} it may hold no handler at all.
 */
@Component
public class ReviewHandlers {
  private final Map<ReviewSubjectType, ReviewSubjectHandler> byType = new EnumMap<>(ReviewSubjectType.class);

  public ReviewHandlers(ObjectProvider<ReviewSubjectHandler> handlers) {
    handlers.orderedStream().forEach(handler -> {
      ReviewSubjectType type = handler.subjectType();
      if (type == null) {
        throw new IllegalStateException(handler.getClass().getName() + " handles no review subject type");
      }
      ReviewSubjectHandler previous = byType.putIfAbsent(type, handler);
      if (previous != null) {
        throw new IllegalStateException("Two review handlers for " + type + ": "
            + previous.getClass().getName() + " and " + handler.getClass().getName());
      }
    });
  }

  public Optional<ReviewSubjectHandler> handlerFor(ReviewSubjectType type) {
    return Optional.ofNullable(type == null ? null : byType.get(type));
  }

  /**
   * Passes a stored decision to the owning module. A type nobody handles yet (a module that has not registered its handler,
   * or CHUNK before V025) is refused, so the queue rolls back its review event instead of recording a decision that
   * changed nothing.
   */
  public void apply(ReviewDecision decision) {
    if (decision == null || decision.subjectType() == null) {
      throw ApiException.invalid("INVALID_REVIEW_DECISION", "Quyết định duyệt không hợp lệ.");
    }
    handlerFor(decision.subjectType())
        .orElseThrow(() -> ApiException.invalid(
            "REVIEW_SUBJECT_UNSUPPORTED", "Chưa hỗ trợ duyệt loại nội dung " + decision.subjectType() + "."))
        .apply(decision);
  }
}
