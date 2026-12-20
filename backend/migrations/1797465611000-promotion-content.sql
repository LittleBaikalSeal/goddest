-- Up Migration
-- The original expired cards only specify their last day.
ALTER TABLE promotions
  ADD COLUMN card_title text CHECK (btrim(card_title) <> ''),
  ALTER COLUMN starts_at DROP NOT NULL,
  ADD CONSTRAINT promotion_publication_start CHECK (status <> 'published' OR starts_at IS NOT NULL);
