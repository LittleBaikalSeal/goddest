-- Up Migration
-- Keep the original framing and the two unique home roles as the automatic layout.
ALTER TABLE specialists ADD COLUMN portrait_placements jsonb NOT NULL DEFAULT '{}'
  CHECK (jsonb_typeof(portrait_placements)='object');
