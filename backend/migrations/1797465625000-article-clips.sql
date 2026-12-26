-- Up Migration
-- Preserve existing local videos. Article clips can also point to a canonical VK URL.
ALTER TABLE videos
  ALTER COLUMN asset_id DROP NOT NULL,
  ADD COLUMN vk_video text,
  ADD COLUMN article_clip boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT video_source CHECK (
    (asset_id IS NOT NULL AND vk_video IS NULL) OR
    (asset_id IS NULL AND vk_video IS NOT NULL AND
      vk_video ~ '^https://vkvideo[.]ru/video-?[1-9][0-9]{0,14}_[1-9][0-9]{0,14}$')
  );
CREATE INDEX ON article_blocks(video_id) WHERE video_id IS NOT NULL;
