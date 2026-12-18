-- Up Migration
CREATE UNIQUE INDEX ON media_assets(sha256) WHERE sha256 IS NOT NULL AND state IN ('processing','ready');
CREATE INDEX ON media_assets(next_attempt_at,id) WHERE state IN ('processing','deleting');
CREATE INDEX ON media_assets(next_attempt_at,id) WHERE state='ready' AND next_attempt_at IS NOT NULL;
CREATE INDEX ON media_assets(expires_at,id) WHERE expires_at IS NOT NULL;
CREATE UNIQUE INDEX ON specialists((home_portrait->>'role')) WHERE status='published' AND home_portrait IS NOT NULL;
CREATE UNIQUE INDEX ON specializations(lower(btrim(title)));
CREATE INDEX ON service_categories(parent_id,position,id);
CREATE INDEX ON price_categories(parent_id,position,id);
CREATE INDEX ON services(category_id,position,id);
CREATE UNIQUE INDEX ON services(category_id) WHERE is_landing;
CREATE UNIQUE INDEX ON service_price_items(service_id) WHERE is_primary;
CREATE INDEX ON price_item_categories(category_id,position,price_item_id);
CREATE INDEX ON promotions(ends_at,starts_at) WHERE status='published';
CREATE INDEX ON works(category_id,position,id);
CREATE INDEX ON work_photos(asset_id,preview_recipe);
CREATE INDEX ON review_sources(branch_id,provider);
CREATE INDEX ON reviews(imported_at DESC,id) WHERE status='published' AND deleted_at IS NULL;
CREATE INDEX ON reviews(status,imported_at DESC,id);
CREATE INDEX ON reviews(branch_id,imported_at DESC,id);
CREATE UNIQUE INDEX ON review_media(review_id) WHERE kind='video';
CREATE UNIQUE INDEX ON platform_ratings(provider,branch_id) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX ON platform_ratings(provider) WHERE branch_id IS NULL;
CREATE UNIQUE INDEX ON articles(pinned) WHERE pinned AND status='published';
CREATE INDEX ON articles(published_at DESC,position,id) WHERE status='published';
CREATE INDEX ON articles(type,published_at DESC,position,id) WHERE status='published';
CREATE INDEX ON catalog_imports(actor_id,created_at DESC);
CREATE INDEX ON catalog_imports(expires_at) WHERE state='preview';
CREATE INDEX ON admin_audit(entity,entity_id,occurred_at DESC);
CREATE INDEX ON admin_audit(occurred_at DESC);
CREATE INDEX ON admin_audit(request_id);

-- Index remaining single-column foreign keys without a full leading index.
DO $$
DECLARE ref record;
BEGIN
  FOR ref IN
    SELECT DISTINCT c.conrelid::regclass AS relation, a.attname AS col
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.connamespace='public'::regnamespace
      AND NOT EXISTS (SELECT FROM pg_index i WHERE i.indrelid=c.conrelid
        AND i.indkey[0]=a.attnum AND i.indpred IS NULL)
  LOOP
    EXECUTE format('CREATE INDEX ON %s (%I)',ref.relation,ref.col);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO goddess_app;
REVOKE UPDATE, DELETE ON admin_audit FROM goddess_app;
REVOKE INSERT, UPDATE, DELETE ON pgmigrations FROM goddess_app;
