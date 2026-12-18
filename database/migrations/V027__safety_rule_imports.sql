-- Keep the last imported row separate so tracking alone never changes a UC-17 version.
CREATE TABLE safety.rule_imports (
  catalog_name text PRIMARY KEY,
  rule_id uuid NOT NULL UNIQUE REFERENCES safety.rules(id) ON DELETE CASCADE,
  last_snapshot jsonb NOT NULL
);
