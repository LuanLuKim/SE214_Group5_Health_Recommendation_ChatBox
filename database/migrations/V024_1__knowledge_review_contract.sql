-- UC-17 phase 1 (Flyway 24.1): after V024, before the planned V025 knowledge.chunks/RAG migration.
-- Existing review events (including the M7 loader) remain valid without a subject version.
ALTER TABLE knowledge.review_events
  ADD COLUMN subject_version text,
  ADD CONSTRAINT review_events_subject_version_format
    CHECK (subject_version IS NULL OR subject_version ~ '^[0-9a-f]{64}$');

CREATE INDEX review_events_subject_history_idx
  ON knowledge.review_events (subject_type, subject_id, created_at DESC, id);
CREATE INDEX articles_pending_review_idx
  ON knowledge.articles (submitted_at DESC, id) WHERE review_status = 'PENDING_REVIEW';
CREATE INDEX templates_pending_review_idx
  ON lifestyle.templates (submitted_at DESC, id) WHERE review_status = 'PENDING_REVIEW';

-- Manual evaluations of synthetic test cases. These are not chat messages or publication decisions.
CREATE TABLE knowledge.agent_checks (
  id uuid PRIMARY KEY,
  question text NOT NULL CHECK (length(btrim(question)) BETWEEN 1 AND 4000),
  answer text NOT NULL CHECK (length(btrim(answer)) BETWEEN 1 AND 12000),
  reference_sources jsonb NOT NULL
    CHECK (jsonb_typeof(reference_sources) = 'array')
    CHECK (CASE WHEN jsonb_typeof(reference_sources) = 'array'
      THEN jsonb_array_length(reference_sources) <= 20 ELSE false END),
  verdict text NOT NULL CHECK (verdict IN ('PASS', 'FAIL')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 3000),
  error_category text CHECK (error_category IN ('CONTENT', 'RULE', 'RESPONSE')),
  reviewer_id uuid REFERENCES accounts.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_checks_reviewed_idx ON knowledge.agent_checks (reviewed_at DESC, id);
CREATE INDEX agent_checks_verdict_idx ON knowledge.agent_checks (verdict, reviewed_at DESC, id);
