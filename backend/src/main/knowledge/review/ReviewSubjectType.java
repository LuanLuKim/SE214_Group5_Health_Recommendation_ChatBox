package knowledge.review;

/**
 * What can wait in the shared review queue (knowledge.review_events.subject_type).
 * Add a value together with a migration when a new kind is reviewed. CHUNK (M7 chunks) needs the CHECK
 * of V025 (M2): until then no handler is registered for it and no CHUNK decision can be stored.
 */
public enum ReviewSubjectType {
  ARTICLE,
  TEMPLATE,
  RULE,
  FEEDBACK,
  CHUNK
}
