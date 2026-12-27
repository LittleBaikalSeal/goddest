-- Only in the disposable, network-isolated database created by export.py.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'demo_export' OR
     (SELECT coalesce(max(name),'') FROM pgmigrations) NOT IN ('1797465625000-article-clips','1797465626000-telegram-access','1797465627000-video-editors',
      '1797465628000-employee-history') THEN
    RAISE EXCEPTION 'Unexpected export database or schema';
  END IF;
  IF to_regclass('public.admin_invitations') IS NOT NULL THEN
    TRUNCATE admin_notifications, admin_invitations;
  END IF;
  IF EXISTS (SELECT FROM pg_attribute WHERE attrelid='media_assets'::regclass AND attname='video_editor') THEN
    UPDATE media_assets SET video_editor=NULL, worker_pid=NULL WHERE video_editor IS NOT NULL OR worker_pid IS NOT NULL;
  END IF;
END $$;
TRUNCATE admin_audit, catalog_imports, platform_ratings;
DELETE FROM reviews WHERE status <> 'published' OR deleted_at IS NOT NULL OR demo_key IS NOT NULL;
DELETE FROM review_sources;
DELETE FROM promotions WHERE status <> 'published' OR starts_at IS NULL OR starts_at > now() OR ends_at <= now();
DELETE FROM articles WHERE status <> 'published' OR published_at > now();
DELETE FROM works WHERE status <> 'published';
UPDATE specialists SET practice_source = 'approximate' WHERE practice_source IS NOT NULL;

-- The editable staging snapshot can include unused clips and hidden card videos.
-- Keep derivatives only for clips visible through at least one surviving placement.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_attribute WHERE attrelid='media_assets'::regclass AND attname='video_editor') THEN
    CREATE TEMP TABLE excluded_video ON COMMIT DROP AS
      SELECT id FROM videos v WHERE status<>'published' OR published_at IS NULL OR published_at>now()
        OR EXISTS (SELECT FROM specialists WHERE video_id=v.id AND NOT is_doctor)
        OR NOT (EXISTS (SELECT FROM specialists WHERE video_id=v.id AND is_doctor)
          OR EXISTS (SELECT FROM articles WHERE video_id=v.id)
          OR EXISTS (SELECT FROM article_blocks WHERE video_id=v.id)
          OR EXISTS (SELECT FROM equipment_videos WHERE video_id=v.id));
    UPDATE specialists SET video_id=NULL, vk_video=NULL, video_cover_id=NULL
      WHERE (NOT is_doctor AND (video_id IS NOT NULL OR vk_video IS NOT NULL))
        OR video_id IN (SELECT id FROM excluded_video);
    UPDATE articles SET video_id=NULL WHERE video_id IN (SELECT id FROM excluded_video);
    DELETE FROM article_blocks WHERE video_id IN (SELECT id FROM excluded_video);
    UPDATE services SET video_id=NULL WHERE video_id IS NOT NULL;
    DELETE FROM videos WHERE id IN (SELECT id FROM excluded_video);
  ELSIF EXISTS (SELECT FROM videos) THEN
    RAISE EXCEPTION 'Review video publication before export';
  END IF;
END $$;

-- Stop on unhandled drafts instead of silently publishing their records.
DO $$
DECLARE t text; private_rows boolean;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema='public' AND column_name='status' LOOP
    EXECUTE format('SELECT EXISTS (SELECT FROM %I WHERE status <> ''published'')', t) INTO private_rows;
    IF private_rows THEN RAISE EXCEPTION 'Review unpublished rows in %', t; END IF;
  END LOOP;
END $$;

-- Use a public derivative as the source for each demo asset. No raw uploads leave the host.
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE media_assets DISABLE TRIGGER guard_media;
DELETE FROM media_assets WHERE NOT media_in_use(id);
UPDATE media_assets a SET uploader_id=NULL, upload_expires_at=NULL,
  -- The public catalogue uses these bundled artwork names to select the hero layout.
  original_name=CASE WHEN a.uploader_id IS NULL AND (
    a.original_name IN ('consultation-pair.webp','acne-treatment.webp','trichology-detail.webp')
    OR EXISTS (SELECT FROM services s WHERE s.hero_image_id=a.id AND s.status='published'
      AND a.original_name='stage10-'||s.slug||'.webp')
  ) THEN a.original_name END,
  upload_confirmed_at=NULL, upload_etag=NULL, error_code=NULL, sha256=v.sha256, mime=v.mime,
  bytes=v.bytes, width=v.width, height=v.height, duration_ms=v.duration_ms
FROM (SELECT DISTINCT ON (asset_id) * FROM media_variants
      ORDER BY asset_id, bytes DESC) v WHERE v.asset_id=a.id;
ALTER TABLE media_assets ENABLE TRIGGER guard_media;
DO $$
BEGIN
  IF EXISTS (SELECT FROM media_assets a WHERE state <> 'ready' OR uploader_id IS NOT NULL OR
      NOT EXISTS (SELECT FROM media_variants v WHERE v.asset_id=a.id AND v.sha256=a.sha256)) THEN
    RAISE EXCEPTION 'Missing derivative or unsafe asset';
  END IF;
END $$;
COMMIT;
SELECT json_agg(json_build_object('key',object_key,'sha',encode(sha256,'hex'))) FROM (
  SELECT object_key,sha256 FROM media_assets UNION ALL SELECT object_key,sha256 FROM media_variants
) objects;
