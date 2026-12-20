-- Run on a read-only staging connection. Export aggregate counts only.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

SELECT review_status, count(*) AS articles, count(verified_at) AS verified_articles
FROM knowledge.articles
WHERE NOT is_synthetic
GROUP BY review_status
ORDER BY review_status;

WITH eligible AS (
    SELECT c.id, c.article_id, c.text, c.text_sha256
    FROM knowledge.chunks AS c
    JOIN knowledge.articles AS a ON a.id = c.article_id
    WHERE c.rag_eligible AND c.review_status = 'APPROVED'
      AND a.review_status = 'APPROVED' AND a.verified_at IS NOT NULL
      AND NOT a.is_synthetic
      AND (c.translation_status IS NULL OR c.translation_status IN ('auto_verified', 'reviewer_corrected'))
      AND NOT (c.scope_tags && ARRAY['foreign_service', 'stale_source']::text[])
      AND char_length(a.title) BETWEEN 1 AND 300 AND btrim(a.title) <> ''
      AND char_length(c.text) BETWEEN 1 AND 10000 AND btrim(c.text) <> ''
      AND btrim(a.source_name) <> ''
), result AS (
    SELECT e.article_id,
           CASE
               WHEN previous_review.decision IS NULL THEN 'no_review_event'
               WHEN previous_review.decision <> 'APPROVED' THEN 'latest_event_not_approved'
               WHEN previous_review.reviewed_text_sha256 IS NULL THEN 'approved_without_digest'
               WHEN previous_review.reviewed_text_sha256 <> encode(sha256(convert_to(e.text, 'UTF8')), 'hex')
                 OR previous_review.reviewed_text_sha256 <> e.text_sha256 THEN 'content_digest_mismatch'
               ELSE 'approved_content_matches'
           END AS evidence
    FROM eligible AS e
    LEFT JOIN LATERAL (
        SELECT decision, reviewed_text_sha256
        FROM knowledge.review_events
        WHERE subject_type = 'CHUNK' AND subject_id = e.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
    ) AS previous_review ON true
)
SELECT evidence, count(*) AS chunks, count(DISTINCT article_id) AS articles
FROM result
GROUP BY evidence
ORDER BY evidence;

ROLLBACK;
