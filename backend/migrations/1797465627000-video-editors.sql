-- Up Migration
-- A poster belongs to its placement. Editing it must not change a shared library clip.
DO $$
DECLARE rel text; checks text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['specialists','reviews','article_blocks','equipment_videos'] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN video_cover_id uuid REFERENCES media_assets ON DELETE RESTRICT',rel);
    EXECUTE format('CREATE INDEX ON %I(video_cover_id)',rel);
    EXECUTE format('CREATE TRIGGER check_video_cover BEFORE INSERT OR UPDATE OF video_cover_id ON %I
      FOR EACH ROW EXECUTE FUNCTION check_media_ref(''video_cover_id'',''image'')',rel);
    EXECUTE format('CREATE TRIGGER expiry_video_cover_id AFTER INSERT OR UPDATE OF video_cover_id OR DELETE ON %I
      FOR EACH ROW EXECUTE FUNCTION sync_media_expiry(''video_cover_id'')',rel);
  END LOOP;
  SELECT string_agg(format('EXISTS (SELECT FROM %s WHERE %I=$1)', c.conrelid::regclass, a.attname), ' OR '
    ORDER BY c.conrelid, a.attname) INTO checks
  FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
  WHERE c.contype='f' AND c.confrelid='media_assets'::regclass AND c.conrelid<>'media_variants'::regclass;
  EXECUTE format('CREATE OR REPLACE FUNCTION media_in_use(uuid) RETURNS boolean LANGUAGE sql VOLATILE AS %L',
    'SELECT '||checks);
END $$;

ALTER TABLE specialists ADD CHECK (video_cover_id IS NULL OR video_id IS NOT NULL OR vk_video IS NOT NULL);
ALTER TABLE article_blocks ADD CHECK (video_cover_id IS NULL OR kind='video');
ALTER TABLE videos ADD COLUMN equipment_clip boolean NOT NULL DEFAULT false;
ALTER TABLE reviews ADD COLUMN vk_video text CHECK (vk_video ~ '^https://vkvideo[.]ru/video-?[1-9][0-9]{0,14}_[1-9][0-9]{0,14}$');
CREATE OR REPLACE FUNCTION check_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM reviews r WHERE r.id=NEW.id AND
    ((r.deleted_at IS NOT NULL AND (r.vk_video IS NOT NULL OR r.video_cover_id IS NOT NULL OR EXISTS (SELECT FROM review_media WHERE review_id=r.id)))
      OR (r.deleted_at IS NULL AND btrim(r.body)='' AND r.vk_video IS NULL AND NOT EXISTS (SELECT FROM review_media WHERE review_id=r.id))
      OR (r.vk_video IS NOT NULL AND EXISTS (SELECT FROM review_media WHERE review_id=r.id AND kind='video'))
      OR (r.video_cover_id IS NOT NULL AND r.vk_video IS NULL AND NOT EXISTS (SELECT FROM review_media WHERE review_id=r.id AND kind='video'))))
  THEN RAISE EXCEPTION 'invalid review attachments' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

ALTER TABLE media_assets ADD COLUMN video_editor varchar(120), ADD COLUMN worker_pid integer;
CREATE INDEX video_resume ON media_assets(uploader_id,video_editor,created_at DESC) WHERE video_editor IS NOT NULL;
