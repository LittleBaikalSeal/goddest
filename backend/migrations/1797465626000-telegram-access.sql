-- Up Migration
-- One invitation is also the immutable identity of a request and its eventual grant.
-- A stale button referencing an old grant cannot revoke a later one.
CREATE TABLE admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash bytea UNIQUE CHECK (octet_length(token_hash)=32),
  created_by bigint NOT NULL CHECK (created_by>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
  state text NOT NULL DEFAULT 'issued' CHECK (state IN ('issued','cancelled','pending','rejected','active','revoked')),
  telegram_id bigint CHECK (telegram_id BETWEEN 1 AND 9007199254740991),
  display_name varchar(260), username varchar(64), requested_at timestamptz,
  decided_by bigint CHECK (decided_by>0), decided_at timestamptz,
  revoked_by bigint CHECK (revoked_by>0), revoked_at timestamptz,
  CHECK (expires_at>created_at AND expires_at<=created_at+interval '24 hours'),
  CHECK ((state='issued')=(token_hash IS NOT NULL)),
  CHECK ((state IN ('issued','cancelled'))=(telegram_id IS NULL)),
  CHECK ((telegram_id IS NULL)=(requested_at IS NULL) AND (telegram_id IS NULL)=(display_name IS NULL)),
  CHECK ((state IN ('issued','pending'))=(decided_by IS NULL) AND (decided_by IS NULL)=(decided_at IS NULL)),
  CHECK ((state='revoked')=(revoked_at IS NOT NULL) AND (revoked_at IS NULL)=(revoked_by IS NULL)),
  CHECK (decided_by<>telegram_id AND revoked_by<>telegram_id)
);
CREATE UNIQUE INDEX admin_one_grant ON admin_invitations(telegram_id) WHERE state='active';
CREATE INDEX admin_requests ON admin_invitations(state,expires_at);
CREATE INDEX admin_history ON admin_invitations(telegram_id,revoked_at);
CREATE TABLE admin_notifications (
  invitation_id uuid NOT NULL REFERENCES admin_invitations(id),
  owner_id bigint NOT NULL, message_id bigint NOT NULL,
  PRIMARY KEY(invitation_id,owner_id,message_id)
);
GRANT SELECT, INSERT, UPDATE ON admin_invitations TO goddess_app;
GRANT SELECT, INSERT ON admin_notifications TO goddess_app;
GRANT SELECT ON admin_invitations, admin_notifications TO goddess_backup;
