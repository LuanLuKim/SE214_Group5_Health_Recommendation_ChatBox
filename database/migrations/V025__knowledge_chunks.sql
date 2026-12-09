-- UC-17 / #209: the M7 loader and CHUNK review handler now use this shared production schema.
-- New chunks stay outside RAG until UC-17 approves them; the retriever applies source/tag filters.
CREATE TABLE knowledge.chunks (
  id uuid PRIMARY KEY,
  article_id uuid NOT NULL REFERENCES knowledge.articles(id) ON DELETE CASCADE,
  chunk_key text NOT NULL UNIQUE,
  heading text,
  heading_path text[] NOT NULL DEFAULT '{}',
  text text NOT NULL,
  original_text text,
  language text NOT NULL,
  word_count int NOT NULL DEFAULT 0,
  text_sha256 char(64) NOT NULL,
  scope_tags text[] NOT NULL DEFAULT '{}',
  rule_tags text[] NOT NULL DEFAULT '{}',
  review_status text NOT NULL DEFAULT 'DRAFT'
    CHECK (review_status IN ('DRAFT','PENDING_REVIEW','APPROVED','RETURNED','RETIRED')),
  rag_eligible boolean NOT NULL DEFAULT false,
  source_url text NOT NULL,
  fetched_at timestamptz NOT NULL,
  normalizer_version text,
  translation_model text,
  translation_status text
    CHECK (translation_status IN ('pending','auto_verified','flagged','reviewer_corrected')),
  search tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(heading, '') || ' ' || text)) STORED,
  CONSTRAINT chunks_rag_requires_approval CHECK (NOT rag_eligible OR review_status = 'APPROVED')
);

CREATE INDEX chunks_search_idx ON knowledge.chunks USING gin (search);

-- Preserve the existing subject types and audit rows while enabling CHUNK decisions.
ALTER TABLE knowledge.review_events DROP CONSTRAINT review_events_subject_type_check;
ALTER TABLE knowledge.review_events ADD CONSTRAINT review_events_subject_type_check
  CHECK (subject_type IN ('ARTICLE','TEMPLATE','RULE','FEEDBACK','CHUNK'));
