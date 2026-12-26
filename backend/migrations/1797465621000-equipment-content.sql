-- Up Migration
CREATE TABLE equipment_articles (
  equipment_id uuid NOT NULL REFERENCES equipment ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES articles ON DELETE CASCADE,
  PRIMARY KEY (equipment_id,article_id)
);
CREATE INDEX ON equipment_articles(article_id);
CREATE TRIGGER parent_revision AFTER INSERT OR DELETE ON equipment_articles
  FOR EACH ROW EXECUTE FUNCTION touch_owner('equipment','equipment_id');

CREATE TABLE equipment_videos (
  equipment_id uuid NOT NULL REFERENCES equipment ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES videos ON DELETE CASCADE,
  PRIMARY KEY (equipment_id,video_id)
);
CREATE INDEX ON equipment_videos(video_id);
CREATE TRIGGER parent_revision AFTER INSERT OR DELETE ON equipment_videos
  FOR EACH ROW EXECUTE FUNCTION touch_owner('equipment','equipment_id');
GRANT SELECT, INSERT, DELETE ON equipment_articles,equipment_videos TO goddess_app;

ALTER TABLE specialists ADD COLUMN vk_video text
  CHECK (vk_video ~ '^https://vkvideo[.]ru/video-?[1-9][0-9]{0,14}_[1-9][0-9]{0,14}$'),
  ADD CONSTRAINT single_intro CHECK (video_id IS NULL OR vk_video IS NULL);
