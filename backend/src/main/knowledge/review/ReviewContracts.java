package knowledge.review;

import java.util.List;
import java.util.UUID;

/**
 * UC-17 HTTP payloads agreed in docs/UC17_REVIEW_CONTRACT.md, mirrored in @health/contracts.
 * Phase 1 defines data shapes only; controllers and server-side validation follow in phases 2–4.
 * ReviewSubjectHandler and ReviewDecision remain the existing M1/M2 extension contract.
 */
public final class ReviewContracts {
  private ReviewContracts() {}

  public enum ContentType { ARTICLE, TEMPLATE, RULE }

  public record QueueItem(
      UUID id, ContentType subjectType, String title, String reviewStatus,
      String sourceName, String sourceUrl, String submittedAt, UUID submittedBy,
      String updatedAt, String version, boolean isSynthetic) {}

  /** subjectType is the discriminator; content is the owning module's public review snapshot. */
  public record Detail<T>(ContentType subjectType, QueueItem item, T content) {}

  /** The authenticated reviewer and event time never come from this input. */
  public record DecisionInput(
      ContentType subjectType, ReviewDecision.Outcome decision, String version, String note) {}

  /** reviewerId is null only after the reviewer's account has been deleted (V017). */
  public record Event(
      UUID id, ReviewSubjectType subjectType, UUID subjectId, String subjectVersion,
      UUID reviewerId, String decision, String note, String createdAt) {}

  public record DecisionResult(Event event, ReviewDecision.Outcome reviewStatus) {}

  public record FeedbackResolutionInput(String status, String note) {}

  public record FeedbackResolutionResult(chat.api.AnonymousFeedbackQuery.AnonymousFeedback feedback, Event event) {}

  public enum AgentVerdict { PASS, FAIL }

  public enum AgentErrorCategory { CONTENT, RULE, RESPONSE }

  public record AgentReference(String name, String url) {}

  /** Only synthetic test cases; no connection to a user's chat session or message. */
  public record AgentCheckInput(
      String question, String answer, List<AgentReference> references, AgentVerdict verdict,
      String note, AgentErrorCategory errorCategory) {}

  public record AgentCheck(
      UUID id, String question, String answer, List<AgentReference> references, AgentVerdict verdict,
      String note, AgentErrorCategory errorCategory, UUID reviewerId, String reviewedAt) {}
}
