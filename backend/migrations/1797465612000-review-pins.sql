-- Up Migration
ALTER TABLE reviews ADD COLUMN pin_position smallint UNIQUE
  CHECK (pin_position IS NULL OR (pin_position BETWEEN 1 AND 3 AND status='published' AND deleted_at IS NULL));
