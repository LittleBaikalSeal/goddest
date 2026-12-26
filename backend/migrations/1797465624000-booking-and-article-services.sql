-- Up Migration
ALTER TABLE branches
  ADD COLUMN extra_phones text[] NOT NULL DEFAULT '{}' CHECK (cardinality(extra_phones) <= 10),
  ADD COLUMN max_url text CHECK (max_url ~ '^https://max[.]ru/[^[:space:]]+$'),
  ADD COLUMN telegram_url text CHECK (telegram_url ~ '^https://t[.]me/[^[:space:]]+$'),
  ADD COLUMN whatsapp_url text CHECK (whatsapp_url ~ '^https://(wa[.]me|api[.]whatsapp[.]com|chat[.]whatsapp[.]com)/[^[:space:]]+$');

CREATE TABLE article_services (
  article_id uuid NOT NULL REFERENCES articles ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services ON DELETE CASCADE,
  PRIMARY KEY (article_id, service_id)
);
CREATE INDEX ON article_services(service_id, article_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON article_services
  FOR EACH ROW EXECUTE FUNCTION touch_owner('articles','article_id');
GRANT SELECT, INSERT, DELETE ON article_services TO goddess_app;
