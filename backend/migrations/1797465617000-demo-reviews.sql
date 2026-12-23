-- Up Migration
-- A NULL key always denotes an ordinary review, including existing and imported rows.
ALTER TABLE reviews ADD COLUMN demo_key text UNIQUE
  CHECK (demo_key IS NULL OR (source_id IS NULL AND demo_key LIKE 'services-v1:%'));
