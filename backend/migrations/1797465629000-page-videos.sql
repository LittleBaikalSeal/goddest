-- Up Migration
-- Publication and presentation belong to the placement, not to the shared file.
ALTER TABLE equipment_videos
  ADD COLUMN position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  ADD COLUMN published_at timestamptz,
  ADD COLUMN title text,
  ADD COLUMN description text;

WITH previous AS (
  SELECT l.equipment_id, l.video_id, v.published_at, v.status,
    row_number() OVER (PARTITION BY l.equipment_id ORDER BY v.position,v.id)-1 AS position
  FROM equipment_videos l JOIN videos v ON v.id=l.video_id
)
UPDATE equipment_videos l SET position=p.position,
  published_at=CASE WHEN p.status='published' THEN p.published_at END
FROM previous p WHERE l.video_id=p.video_id AND l.equipment_id=p.equipment_id;

CREATE TABLE service_videos (
  service_id uuid NOT NULL REFERENCES services ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES videos ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 0),
  published_at timestamptz,
  title text, description text,
  video_cover_id uuid REFERENCES media_assets ON DELETE RESTRICT,
  PRIMARY KEY (service_id,video_id)
);
CREATE INDEX ON service_videos(video_id);
CREATE INDEX ON service_videos(video_cover_id);
GRANT SELECT, INSERT, DELETE ON service_videos TO goddess_app;
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON service_videos
  FOR EACH ROW EXECUTE FUNCTION touch_owner('services','service_id');
CREATE TRIGGER check_video_cover BEFORE INSERT OR UPDATE OF video_cover_id ON service_videos
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('video_cover_id','image');
CREATE TRIGGER expiry_video_cover_id AFTER INSERT OR UPDATE OF video_cover_id OR DELETE ON service_videos
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('video_cover_id');

-- Rebuild the reference check used by media expiry, including service posters.
DO $$
DECLARE checks text;
BEGIN
  SELECT string_agg(format('EXISTS (SELECT FROM %s WHERE %I=$1)', c.conrelid::regclass, a.attname), ' OR '
    ORDER BY c.conrelid, a.attname) INTO checks
  FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
  WHERE c.contype='f' AND c.confrelid='media_assets'::regclass AND c.conrelid<>'media_variants'::regclass;
  EXECUTE format('CREATE OR REPLACE FUNCTION media_in_use(uuid) RETURNS boolean LANGUAGE sql VOLATILE AS %L',
    'SELECT '||checks);
END $$;
