#!/bin/sh
set -eu
export BACKUP_PASSWORD="$(cat /run/secrets/backup_password)"
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "$POSTGRES_DB" <<'SQL'
\getenv backup_password BACKUP_PASSWORD
BEGIN;
SELECT NOT EXISTS(SELECT FROM pg_roles WHERE rolname='goddess_backup') AS create_backup \gset
\if :create_backup
CREATE ROLE goddess_backup LOGIN PASSWORD :'backup_password';
\endif
GRANT CONNECT ON DATABASE goddess TO goddess_backup;
GRANT USAGE ON SCHEMA public TO goddess_backup;
ALTER ROLE goddess_backup SET default_transaction_read_only = on;
ALTER ROLE goddess_app SET lock_timeout = '2s';
ALTER ROLE goddess_app SET statement_timeout = '15s';
ALTER ROLE goddess_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE goddess_migrator SET lock_timeout = '30s';
ALTER ROLE goddess_backup SET lock_timeout = '60s';
COMMIT;
SQL
