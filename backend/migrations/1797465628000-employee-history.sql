-- Up Migration
-- Preserve existing audit rows. Equal transaction timestamps need a stable tie breaker.
CREATE INDEX admin_audit_timeline ON admin_audit (occurred_at DESC, id DESC)
  WHERE actor <> 'system' AND entity <> 'media';
CREATE INDEX admin_audit_employee ON admin_audit (telegram_id, occurred_at DESC, id DESC)
  WHERE actor <> 'system' AND entity <> 'media';
