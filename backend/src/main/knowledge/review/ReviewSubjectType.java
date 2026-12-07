package knowledge.review;

/**
 * What can wait in the shared review queue (knowledge.review_events.subject_type).
 * Add a value together with a migration when a new kind is reviewed. CHUNK uses the CHECK of V025
 * and its registered postgres handler; its HTTP reader/contract is integrated separately in #58.
 */
public enum ReviewSubjectType {
  ARTICLE,
  TEMPLATE,
  RULE,
  FEEDBACK,
  CHUNK
}
