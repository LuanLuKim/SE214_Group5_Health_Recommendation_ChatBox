ALTER TABLE knowledge.review_events
    ADD COLUMN reviewed_text_sha256 text
    CONSTRAINT review_events_reviewed_text_sha256_format
    CHECK (reviewed_text_sha256 ~ '^[0-9a-f]{64}$');
