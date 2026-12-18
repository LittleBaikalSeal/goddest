#!/bin/sh
set -eu
export APP_PASSWORD="$(cat /run/secrets/app_password)"
export MIGRATOR_PASSWORD="$(cat /run/secrets/migrator_password)"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password APP_PASSWORD
\getenv migrator_password MIGRATOR_PASSWORD
BEGIN;
CREATE ROLE goddess_app LOGIN PASSWORD :'app_password';
CREATE ROLE goddess_migrator LOGIN PASSWORD :'migrator_password';
REVOKE ALL ON DATABASE goddess FROM PUBLIC;
GRANT CONNECT ON DATABASE goddess TO goddess_app, goddess_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO goddess_app;
GRANT USAGE, CREATE ON SCHEMA public TO goddess_migrator;
COMMIT;
SQL
