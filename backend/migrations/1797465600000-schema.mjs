// Initial schema. Keep these fragments local to this immutable migration.
const id = 'id uuid PRIMARY KEY DEFAULT gen_random_uuid()'
const versioned = `${id},
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()`
const position = 'position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999)'
const status = `status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  published_at timestamptz, CHECK (status <> 'published' OR published_at IS NOT NULL)`
const publication = `${versioned}, ${position}, ${status}`
const slug = `slug text NOT NULL UNIQUE CHECK (length(slug) <= 120 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  slug_locked boolean NOT NULL DEFAULT false, CHECK (status <> 'published' OR slug_locked)`
const title = "title text NOT NULL CHECK (btrim(title) <> '')"
const description = "description text NOT NULL DEFAULT ''"
const money = name => `${name} bigint CHECK (${name} BETWEEN 0 AND 9007199254740991)`
const amounts = `${money('amount')}, ${money('old_amount')},
  CHECK (old_amount IS NULL OR (amount IS NOT NULL AND old_amount > amount))`
const fk = table => `uuid REFERENCES ${table}(id) ON DELETE RESTRICT`
const asset = fk('media_assets')

export function up(pgm) {
  pgm.sql(`
CREATE TABLE media_assets (
  ${versioned},
  kind text NOT NULL CHECK (kind IN ('image','video')),
  requested_profiles text[] NOT NULL DEFAULT '{}',
  state text NOT NULL CHECK (state IN ('uploading','processing','ready','failed','deleting')),
  object_key text NOT NULL UNIQUE CHECK (btrim(object_key) <> ''),
  original_name text, mime text, bytes bigint CHECK (bytes > 0),
  sha256 bytea CHECK (octet_length(sha256)=32),
  width integer CHECK (width>0), height integer CHECK (height>0),
  duration_ms bigint CHECK (duration_ms IS NULL OR (duration_ms>0 AND kind='video')),
  uploader_id bigint, expires_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts>=0),
  next_attempt_at timestamptz, error_code text,
  CHECK (state NOT IN ('processing','ready') OR
    (sha256 IS NOT NULL AND bytes IS NOT NULL AND mime IS NOT NULL AND btrim(mime)<>'') ),
  CHECK (state <> 'ready' OR (width IS NOT NULL AND height IS NOT NULL
    AND (kind='image' OR duration_ms IS NOT NULL)))
);
CREATE TABLE media_variants (
  ${id}, asset_id uuid NOT NULL REFERENCES media_assets ON DELETE CASCADE,
  profile text NOT NULL CHECK (btrim(profile)<>''), recipe integer NOT NULL CHECK (recipe>0),
  object_key text NOT NULL UNIQUE CHECK (btrim(object_key)<>''),
  mime text NOT NULL CHECK (btrim(mime)<>''), bytes bigint NOT NULL CHECK (bytes>0),
  sha256 bytea NOT NULL CHECK (octet_length(sha256)=32),
  width integer NOT NULL CHECK (width>0), height integer NOT NULL CHECK (height>0),
  duration_ms bigint CHECK (duration_ms>0), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(asset_id,profile,recipe)
);
CREATE TABLE videos (
  ${publication}, ${title}, ${description}, asset_id ${asset} NOT NULL, cover_id ${asset}
);
CREATE TABLE branches (
  ${publication}, ${slug}, name text,
  address varchar(200) NOT NULL CHECK (btrim(address)<>''),
  phone varchar(32) NOT NULL CHECK (phone ~ '^[+]?[0-9 ()-]+$'
    AND length(regexp_replace(phone,'[^0-9]','','g')) BETWEEN 5 AND 15),
  map_url text NOT NULL CHECK (map_url ~ '^https?://[^/ ]+'), map_oid text,
  latitude numeric(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
  CHECK ((latitude IS NULL)=(longitude IS NULL)),
  timezone text NOT NULL DEFAULT 'Europe/Ulyanovsk' CHECK (timezone='Europe/Ulyanovsk'),
  hours jsonb CHECK (jsonb_typeof(hours)='object'),
  directions jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(directions)='array'),
  entrance text
);
CREATE TABLE branch_media (
  branch_id uuid NOT NULL REFERENCES branches ON DELETE CASCADE, asset_id ${asset} NOT NULL,
  ${position}, PRIMARY KEY(branch_id,asset_id),
  UNIQUE(branch_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE loyalty_program (
  ${versioned}, ${status}, singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  ${title}, description text NOT NULL CHECK (btrim(description)<>''),
  terms text NOT NULL CHECK (btrim(terms)<>''), image_id ${asset}
);
CREATE TABLE loyalty_offers (
  ${publication}, ${slug}, ${title}, ${description}, conditions text, image_id ${asset},
  points integer CHECK (points>0), CHECK (status<>'published' OR points IS NOT NULL)
);
CREATE TABLE specialists (
  ${publication}, surname text NOT NULL CHECK (btrim(surname)<>''),
  given text NOT NULL CHECK (btrim(given)<>''), ${description},
  portrait_id ${asset}, portrait_width numeric NOT NULL CHECK (portrait_width>0 AND portrait_width<'Infinity'),
  face_center numeric NOT NULL CHECK (face_center BETWEEN 0 AND 100),
  home_portrait jsonb, video_id ${fk('videos')},
  CHECK (status<>'published' OR portrait_id IS NOT NULL),
  CHECK (home_portrait IS NULL OR (jsonb_typeof(home_portrait)='object'
    AND home_portrait->>'role' IN ('primary','secondary')
    AND jsonb_typeof(home_portrait->'x')='number' AND jsonb_typeof(home_portrait->'y')='number'
    AND jsonb_typeof(home_portrait->'width')='number' AND (home_portrait->>'width')::numeric>0
    AND jsonb_typeof(home_portrait->'height')='number' AND (home_portrait->>'height')::numeric>0) IS TRUE)
);
CREATE TABLE specializations (${versioned}, ${position}, ${title});
${['service_categories','price_categories'].map(table => `
CREATE TABLE ${table} (
  ${publication}, ${slug}, ${title}, parent_id ${fk(table)},
  CHECK (parent_id IS DISTINCT FROM id)
);`).join('')}
CREATE TABLE services (
  ${publication}, ${slug}, category_id ${fk('service_categories')} NOT NULL,
  is_landing boolean NOT NULL DEFAULT false,
  kind text NOT NULL CHECK (kind IN ('procedure','consultation')),
  ${title}, card_title text, summary text NOT NULL DEFAULT '', ${description},
  card_image_id ${asset}, hero_image_id ${asset}, video_id ${fk('videos')},
  indications jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(indications)='array'),
  contraindications jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(contraindications)='array'),
  mechanism text, details jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(details)='array'),
  price_mode text NOT NULL DEFAULT 'none' CHECK (price_mode IN ('none','primary','from')),
  CHECK (status<>'published' OR kind='consultation' OR coalesce(card_image_id,hero_image_id) IS NOT NULL)
);
CREATE TABLE price_items (
  ${publication}, ${title}, medical_code varchar(64), price_kind text NOT NULL,
  ${amounts}, ${money('amount_max')}, duration_min integer CHECK (duration_min>0),
  CHECK (old_amount IS NULL OR price_kind='fixed'),
  CHECK ((price_kind IN ('fixed','from') AND amount IS NOT NULL AND amount_max IS NULL)
    OR (price_kind='range' AND amount IS NOT NULL AND amount_max IS NOT NULL AND amount_max>amount)
    OR (price_kind IN ('alternatives','unspecified') AND amount IS NULL AND amount_max IS NULL))
);
CREATE TABLE price_item_options (
  price_item_id uuid NOT NULL REFERENCES price_items ON DELETE CASCADE,
  ${position}, ${money('amount')} NOT NULL, label text, PRIMARY KEY(price_item_id,position)
);
CREATE TABLE promotions (
  ${publication}, ${slug}, ${title}, ${description}, conditions text NOT NULL DEFAULT '',
  image_id ${asset}, hero_image_id ${asset}, combined boolean NOT NULL DEFAULT false,
  ${amounts}, starts_at timestamptz NOT NULL, ends_at timestamptz,
  CHECK (ends_at IS NULL OR starts_at<ends_at), CHECK (status<>'published' OR image_id IS NOT NULL)
);
CREATE TABLE works (
  ${publication}, title varchar(120) NOT NULL CHECK (btrim(title)<>''),
  description varchar(2000) NOT NULL DEFAULT '', category_id ${fk('service_categories')},
  service_label varchar(160), consent boolean,
  CHECK (status<>'published' OR category_id IS NOT NULL)
);
CREATE TABLE work_photos (
  work_id uuid NOT NULL REFERENCES works ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('before','after')), asset_id ${asset} NOT NULL,
  preview_recipe integer NOT NULL CHECK (preview_recipe>0),
  preview_profile text GENERATED ALWAYS AS ('work-preview'::text) STORED,
  FOREIGN KEY(asset_id,preview_profile,preview_recipe)
    REFERENCES media_variants(asset_id,profile,recipe) ON DELETE RESTRICT,
  transform jsonb NOT NULL CHECK ((jsonb_typeof(transform)='object'
    AND jsonb_typeof(transform->'offsetX')='number' AND jsonb_typeof(transform->'offsetY')='number'
    AND jsonb_typeof(transform->'scale')='number' AND (transform->>'scale')::numeric BETWEEN 1 AND 16
    AND jsonb_typeof(transform->'rotation')='number' AND (transform->>'rotation')::numeric BETWEEN -180 AND 180) IS TRUE),
  PRIMARY KEY(work_id,side), UNIQUE(work_id,asset_id)
);
CREATE TABLE review_sources (
  ${versioned}, provider text NOT NULL CHECK (provider IN ('yandex','2gis')),
  organization_key text NOT NULL CHECK (btrim(organization_key)<>''), city_slug text,
  branch_id ${fk('branches')} NOT NULL, enabled boolean NOT NULL DEFAULT true,
  last_attempt_at timestamptz, last_success_at timestamptz, last_error text,
  imported_count integer NOT NULL DEFAULT 0 CHECK (imported_count>=0),
  lease_token uuid, lease_until timestamptz, UNIQUE(provider,organization_key),
  CHECK ((lease_token IS NULL)=(lease_until IS NULL)),
  CHECK ((provider='2gis')=(city_slug IS NOT NULL) AND btrim(city_slug)<>'' OR
    (provider='yandex' AND city_slug IS NULL))
);
CREATE TABLE reviews (
  ${versioned}, author varchar(200) CHECK (btrim(author)<>''), body text NOT NULL DEFAULT '',
  rating numeric CHECK (rating BETWEEN 1 AND 5), avatar_id ${asset},
  reviewed_at timestamptz, date_label varchar(100) CHECK (btrim(date_label)<>''),
  branch_id ${fk('branches')}, source_id ${fk('review_sources')},
  manual_provider text CHECK (manual_provider IN ('manual','yandex','2gis')),
  import_key bytea UNIQUE CHECK (octet_length(import_key)=32),
  content_hash bytea CHECK (octet_length(content_hash)=32),
  imported_at timestamptz NOT NULL DEFAULT now(), moderated_at timestamptz, published_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected','hidden')),
  deleted_at timestamptz,
  CHECK ((source_id IS NULL AND manual_provider IS NOT NULL AND import_key IS NULL AND content_hash IS NULL
          AND imported_at=created_at)
    OR (source_id IS NOT NULL AND manual_provider IS NULL AND branch_id IS NULL
          AND import_key IS NOT NULL AND content_hash IS NOT NULL)),
  CHECK (status<>'published' OR published_at IS NOT NULL),
  CHECK ((deleted_at IS NULL AND author IS NOT NULL AND (reviewed_at IS NOT NULL OR date_label IS NOT NULL))
    OR (deleted_at IS NOT NULL AND source_id IS NOT NULL AND status='hidden' AND body=''
        AND author IS NULL AND rating IS NULL AND avatar_id IS NULL AND reviewed_at IS NULL AND date_label IS NULL))
);
CREATE TABLE review_media (
  review_id uuid NOT NULL REFERENCES reviews ON DELETE CASCADE, asset_id ${asset} NOT NULL,
  kind text NOT NULL CHECK (kind IN ('photo','video')), ${position},
  PRIMARY KEY(review_id,asset_id), UNIQUE(review_id,kind,position)
);
CREATE TABLE platform_ratings (
  ${versioned}, provider text NOT NULL CHECK (provider IN ('yandex','2gis','google','zoon','prodoctorov')),
  branch_id ${fk('branches')}, score numeric NOT NULL CHECK (score BETWEEN 0 AND 5),
  review_count integer CHECK (review_count>=0), measured_at timestamptz NOT NULL,
  evidence text NOT NULL CHECK (btrim(evidence)<>'')
);
CREATE TABLE articles (
  ${publication}, ${slug}, type text NOT NULL CHECK (type IN ('article','news')),
  ${title}, summary text NOT NULL CHECK (btrim(summary)<>''), image_id ${asset}, cover_id ${asset},
  video_id ${fk('videos')}, author_id ${fk('specialists')}, byline jsonb, author_portrait_id ${asset},
  pinned boolean NOT NULL DEFAULT false,
  CHECK (author_id IS NULL OR byline IS NULL), CHECK (author_portrait_id IS NULL OR byline IS NOT NULL),
  CHECK (byline IS NULL OR (jsonb_typeof(byline->'name')='string' AND jsonb_typeof(byline->'specialty')='string') IS TRUE),
  CHECK (status<>'published' OR (image_id IS NOT NULL AND cover_id IS NOT NULL))
);
CREATE TABLE article_blocks (
  article_id uuid NOT NULL REFERENCES articles ON DELETE CASCADE, ${position},
  kind text NOT NULL CHECK (kind IN ('heading','text','note','table','image','video')),
  payload jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(payload)='object'),
  image_id ${asset}, video_id ${fk('videos')}, PRIMARY KEY(article_id,position),
  CHECK ((kind='image')=(image_id IS NOT NULL) AND (kind='video')=(video_id IS NOT NULL)),
  CHECK ((CASE kind
    WHEN 'image' THEN jsonb_typeof(payload->'alt')='string'
    WHEN 'video' THEN true
    WHEN 'table' THEN jsonb_typeof(payload->'columns')='array' AND jsonb_typeof(payload->'rows')='array'
    WHEN 'note' THEN jsonb_typeof(payload->'heading')='string' AND jsonb_typeof(payload->'text')='string'
    ELSE jsonb_typeof(payload->'text')='string' END) IS TRUE)
);
CREATE TABLE catalog_imports (
  ${versioned}, actor_id bigint NOT NULL, file_hash bytea NOT NULL CHECK (octet_length(file_hash)=32),
  format_version integer NOT NULL CHECK (format_version>0),
  state text NOT NULL CHECK (state IN ('validating','invalid','preview','applied','conflict','expired','cancelled')),
  plan jsonb, plan_hash bytea CHECK (octet_length(plan_hash)=32),
  report jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(report)='object'),
  expires_at timestamptz NOT NULL, applied_at timestamptz,
  CHECK (state<>'preview' OR (plan IS NOT NULL AND plan_hash IS NOT NULL)),
  CHECK (state<>'applied' OR applied_at IS NOT NULL)
);
CREATE TABLE admin_audit (
  ${id}, occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL CHECK (actor IN ('telegram','bot','system','development')),
  telegram_id bigint, request_id uuid NOT NULL, action text NOT NULL CHECK (btrim(action)<>''),
  entity text NOT NULL CHECK (btrim(entity)<>''), entity_id uuid NOT NULL,
  old_revision uuid, new_revision uuid, changes jsonb NOT NULL CHECK (jsonb_typeof(changes)='object'),
  import_id ${fk('catalog_imports')}, CHECK (actor NOT IN ('telegram','bot') OR telegram_id IS NOT NULL)
);
`)

  for (const [table, owner, target, ordered = true] of [
    ['specialist_specializations','specialist','specialization'],
    ['specialist_branches','specialist','branch'],
    ['service_specialists','service','specialist'],
    ['service_price_items','service','price_item'],
    ['price_item_categories','price_item','category'],
    ['work_services','work','service'],
    ['work_specialists','work','specialist'],
    ['review_services','review','service',false],
    ['review_specialists','review','specialist',false],
    ['promotion_services','promotion','service'],
    ['loyalty_offer_services','offer','service'],
  ]) {
    const parent = owner === 'offer' ? 'loyalty_offers' : owner + 's'
    const related = { branch: 'branches', category: 'price_categories' }[target] ?? target + 's'
    pgm.sql(`
      CREATE TABLE ${table} (
        ${owner}_id uuid NOT NULL REFERENCES ${parent} ON DELETE CASCADE,
        ${target}_id ${fk(related)} NOT NULL,
        ${ordered ? position + ',' : ''}
        ${table === 'service_price_items' ? 'is_primary boolean NOT NULL DEFAULT false,' : ''}
        PRIMARY KEY(${owner}_id,${target}_id)
      );
      CREATE INDEX ON ${table} (${target}_id,${owner}_id);
      ${ordered ? 'CREATE INDEX ON ' + table + '(' + owner + '_id,position,' + target + '_id);' : ''}
    `)
  }
}
