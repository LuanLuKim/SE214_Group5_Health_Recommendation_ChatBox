-- Fictional UI fixtures only; run exclusively against the uc143-phase1 database.
-- Stable IDs and an upsert make preparation repeatable. No medical advice.
BEGIN;
INSERT INTO knowledge.articles
  (id,title,topic,content,source_name,source_url,verified_at,updated_at,review_status,is_synthetic)
SELECT
  ('14300000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
  '[TEST] UC143 Bài giả lập ' || lpad(n::text,2,'0'),
  CASE WHEN n <= 21 THEN 'UC143 Chủ đề A' ELSE 'UC143 Chủ đề B' END,
  'Nội dung giả lập UC143 để kiểm tra giao diện. Không phải hướng dẫn y tế.',
  'UC143 Synthetic fixture','https://example.invalid/uc143/' || n,
  CASE WHEN n = 25 THEN NULL ELSE '2026-11-01T00:00:00Z'::timestamptz END,
  '2026-11-02T00:00:00Z'::timestamptz,
  CASE n WHEN 25 THEN 'DRAFT' WHEN 26 THEN 'RETURNED' WHEN 27 THEN 'RETIRED' ELSE 'APPROVED' END,
  true
FROM generate_series(1,27) n
ON CONFLICT (id) DO UPDATE SET
  title=EXCLUDED.title,topic=EXCLUDED.topic,content=EXCLUDED.content,
  source_name=EXCLUDED.source_name,source_url=EXCLUDED.source_url,
  verified_at=EXCLUDED.verified_at,updated_at=EXCLUDED.updated_at,
  review_status=EXCLUDED.review_status,is_synthetic=EXCLUDED.is_synthetic;
COMMIT;
