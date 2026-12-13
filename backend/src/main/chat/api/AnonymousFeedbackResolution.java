package chat.api;

import java.util.UUID;

/**
 * M4-owned write bridge for the authorized M2 review queue. Requires the caller's transaction:
 * resolving the snapshot and recording the M2 event must commit or roll back together.
 * Does not change AnonymousFeedbackQuery or expose a sender/session/message identifier.
 */
public interface AnonymousFeedbackResolution {
  /** Resolve one OPEN snapshot; sanitize the returned feedback and action note before M2 stores it. */
  Resolution resolve(UUID id, String actionNote);

  record Resolution(AnonymousFeedbackQuery.AnonymousFeedback feedback, String actionNote) {}
}
