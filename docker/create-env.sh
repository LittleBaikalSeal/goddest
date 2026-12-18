#!/bin/sh
# Generate independent credentials only for a new Compose installation.
set -euC
umask 077
file=${1:-.env}
[ ! -e "$file" ] || { echo "Already exists: $file" >&2; exit 1; }
command -v openssl >/dev/null
while IFS= read -r line; do
  case "$line" in
    POSTGRES_PASSWORD=|APP_PASSWORD=|MIGRATOR_PASSWORD=|BACKUP_PASSWORD=|MINIO_BACKUP_SECRET=|MINIO_ROOT_PASSWORD=|MINIO_SECRET_KEY=)
      value=$(openssl rand -hex 32)
      printf '%s%s\n' "$line" "$value" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < .env.example > "$file"
