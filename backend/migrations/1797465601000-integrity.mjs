export function up(pgm) {
  pgm.sql(`
CREATE FUNCTION maintain_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id <> OLD.id THEN RAISE EXCEPTION 'immutable id' USING ERRCODE='23514'; END IF;
  NEW.revision := gen_random_uuid();
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;

CREATE FUNCTION lock_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.slug_locked AND (NOT NEW.slug_locked OR OLD.slug<>NEW.slug) THEN
    RAISE EXCEPTION 'SLUG_LOCKED' USING ERRCODE='23514';
  END IF;
  IF NEW.status='published' THEN NEW.slug_locked := true; END IF;
  RETURN NEW;
END $$;

-- Serialize structural changes within each tree before traversing its ancestors.
CREATE FUNCTION check_tree() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cyclic boolean;
BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(81020, TG_RELID::int);
  EXECUTE format('WITH RECURSIVE ancestors AS (
    SELECT id,parent_id FROM %I WHERE id=$1
    UNION SELECT c.id,c.parent_id FROM %I c JOIN ancestors a ON c.id=a.parent_id
  ) SELECT EXISTS (SELECT FROM ancestors WHERE id=$2)',TG_TABLE_NAME,TG_TABLE_NAME)
    INTO cyclic USING NEW.parent_id,NEW.id;
  IF cyclic THEN RAISE EXCEPTION 'category cycle' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;

-- Serialize changes to child sets on their owner and invalidate stale editors.
CREATE FUNCTION touch_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid;
BEGIN
  IF TG_OP='UPDATE' AND to_jsonb(OLD)->TG_ARGV[1] <> to_jsonb(NEW)->TG_ARGV[1] THEN
    RAISE EXCEPTION 'replace owner via delete and insert' USING ERRCODE='23514';
  END IF;
  owner_id := (coalesce(to_jsonb(NEW),to_jsonb(OLD))->>TG_ARGV[1])::uuid;
  EXECUTE format('UPDATE %I SET updated_at=now() WHERE id=$1',TG_ARGV[0]) USING owner_id;
  RETURN NULL;
END $$;

-- Child mutations fire this deferred check via touch_owner. Read the final state,
-- including the case where the owner itself was removed in the transaction.
CREATE FUNCTION check_price() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item price_items; options_count integer;
BEGIN
  SELECT * INTO item FROM price_items WHERE id=NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT count(*) INTO options_count FROM price_item_options WHERE price_item_id=item.id;
  IF (item.price_kind='alternatives' AND options_count<2)
     OR (item.price_kind<>'alternatives' AND options_count<>0)
     OR (item.status='published' AND NOT EXISTS (SELECT FROM price_item_categories WHERE price_item_id=item.id))
  THEN RAISE EXCEPTION 'invalid options or missing placement' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION check_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM works WHERE id=NEW.id AND status='published') AND
    ((SELECT count(*) FROM work_photos WHERE work_id=NEW.id)<>2 OR
      NOT EXISTS (SELECT FROM work_services WHERE work_id=NEW.id))
  THEN RAISE EXCEPTION 'published work requires a pair and service' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION check_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM reviews r WHERE r.id=NEW.id AND
    ((r.deleted_at IS NOT NULL AND EXISTS (SELECT FROM review_media WHERE review_id=r.id))
      OR (r.deleted_at IS NULL AND btrim(r.body)='' AND NOT EXISTS (SELECT FROM review_media WHERE review_id=r.id))))
  THEN RAISE EXCEPTION 'invalid review attachments' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION check_media_ref() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE file_id uuid; expected text;
BEGIN
  file_id := (to_jsonb(NEW)->>TG_ARGV[0])::uuid;
  IF file_id IS NULL THEN RETURN NEW; END IF;
  expected := TG_ARGV[1];
  IF TG_TABLE_NAME='review_media' AND to_jsonb(NEW)->>'kind'='video' THEN expected:='video'; END IF;
  PERFORM FROM media_assets WHERE id=file_id AND kind=expected AND state='ready' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'missing, unready or wrong media type' USING ERRCODE='23503'; END IF;
  RETURN NEW;
END $$;

CREATE CONSTRAINT TRIGGER valid_price AFTER INSERT OR UPDATE ON price_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_price();
CREATE CONSTRAINT TRIGGER complete_work AFTER INSERT OR UPDATE ON works
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_work();
CREATE CONSTRAINT TRIGGER valid_review AFTER INSERT OR UPDATE ON reviews
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_review();
`)

  const published = ['videos','branches','loyalty_offers','specialists','service_categories',
    'price_categories','services','price_items','promotions','works','articles']
  for (const table of [...published,'media_assets','loyalty_program','specializations','review_sources',
    'reviews','platform_ratings','catalog_imports']) {
    pgm.sql(`
      CREATE TRIGGER revision BEFORE UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION maintain_revision();
      CREATE INDEX ON ${table}(updated_at DESC,id);
    `)
    if (published.includes(table) && table !== 'articles') {
      pgm.sql(`CREATE INDEX ON ${table}(position,created_at DESC,id) WHERE status='published';`)
    }
  }
  for (const table of ['branches','loyalty_offers','service_categories','price_categories','services','promotions','articles']) {
    pgm.sql(`CREATE TRIGGER freeze_slug BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION lock_slug();`)
  }
  for (const table of ['service_categories','price_categories']) {
    pgm.sql(`CREATE TRIGGER no_cycles BEFORE INSERT OR UPDATE OF parent_id ON ${table}
      FOR EACH ROW EXECUTE FUNCTION check_tree();`)
  }
  for (const [owner,key,tables] of [
    ['branches','branch_id',['branch_media']],
    ['specialists','specialist_id',['specialist_specializations','specialist_branches']],
    ['services','service_id',['service_price_items','service_specialists']],
    ['price_items','price_item_id',['price_item_categories','price_item_options']],
    ['works','work_id',['work_services','work_specialists','work_photos']],
    ['reviews','review_id',['review_services','review_specialists','review_media']],
    ['articles','article_id',['article_blocks']],
    ['promotions','promotion_id',['promotion_services']],
    ['loyalty_offers','offer_id',['loyalty_offer_services']],
  ]) {
    for (const table of tables) {
      pgm.sql(`CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION touch_owner('${owner}','${key}');`)
    }
  }
  for (const [table, columns] of Object.entries({
    videos: ['asset_id','cover_id'], branch_media: ['asset_id'], loyalty_program: ['image_id'],
    loyalty_offers: ['image_id'], specialists: ['portrait_id'], services: ['card_image_id','hero_image_id'],
    promotions: ['image_id','hero_image_id'], work_photos: ['asset_id'], reviews: ['avatar_id'],
    review_media: ['asset_id'], articles: ['image_id','cover_id','author_portrait_id'], article_blocks: ['image_id'],
  })) {
    for (const column of columns) {
      const kind = table === 'videos' && column === 'asset_id' ? 'video' : 'image'
      pgm.sql(`CREATE TRIGGER check_${column} BEFORE INSERT OR UPDATE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION check_media_ref('${column}','${kind}');`)
    }
  }
}
