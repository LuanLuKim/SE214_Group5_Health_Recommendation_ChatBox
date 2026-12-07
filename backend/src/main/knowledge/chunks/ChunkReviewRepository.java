package knowledge.chunks;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/** SQL of the CHUNK review. Values are always bound. */
class ChunkReviewRepository {
  /**
   * RAG needs both approvals and a usable translation (ingest/README.md): NULL is a chunk written in
   * Vietnamese at the source; 'pending' and 'flagged' are never switched on. Warning tags
   * (stale_source, ui_leftover, foreign_service) are shown to the reviewer and filtered by the retriever.
   */
  private static final String TRANSLATED_AND_PUBLISHED =
      """
      (c.translation_status IS NULL OR c.translation_status IN ('auto_verified', 'reviewer_corrected'))
      AND EXISTS (
        SELECT 1 FROM knowledge.articles a
        WHERE a.id = c.article_id AND a.review_status = 'APPROVED'
          AND a.verified_at IS NOT NULL AND NOT a.is_synthetic)
      """;

  private final JdbcClient jdbc;

  ChunkReviewRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /**
   * Locks the article, then the chunk: the same order as the loader and an article decision, so a
   * concurrent article decision is either visible to this one or waits for it. The loader writes
   * chunks as DRAFT and nobody authors them, so DRAFT is already waiting for review.
   */
  boolean lockReviewable(UUID id) {
    Optional<UUID> article = jdbc.sql("""
        SELECT id FROM knowledge.articles
        WHERE id = (SELECT article_id FROM knowledge.chunks WHERE id = ?)
        FOR SHARE
        """)
        .param(id)
        .query(UUID.class)
        .optional();
    return article.isPresent() && jdbc.sql("""
        SELECT id FROM knowledge.chunks
        WHERE id = ? AND article_id = ? AND review_status IN ('DRAFT', 'PENDING_REVIEW')
        FOR UPDATE
        """)
        .params(id, article.get())
        .query(UUID.class)
        .optional()
        .isPresent();
  }

  void applyReview(UUID id, boolean approved) {
    int updated = jdbc.sql("""
        UPDATE knowledge.chunks c
           SET review_status = ?,
               rag_eligible = ? AND
        """ + TRANSLATED_AND_PUBLISHED + """
         WHERE c.id = ? AND c.review_status IN ('DRAFT', 'PENDING_REVIEW')
        """)
        .params(approved ? "APPROVED" : "RETURNED", approved, id)
        .update();
    if (updated != 1) {
      throw new IllegalStateException("Expected exactly one reviewable chunk to update");
    }
  }

  void refreshEligibility(UUID articleId) {
    jdbc.sql("""
        UPDATE knowledge.chunks c
           SET rag_eligible = c.review_status = 'APPROVED' AND
        """ + TRANSLATED_AND_PUBLISHED + """
         WHERE c.article_id = ?
        """)
        .param(articleId)
        .update();
  }
}
