#!/bin/sh
set -eu
umask 077
export MC_CONFIG_DIR=/tmp/mc
trap 'rm -rf "$MC_CONFIG_DIR" /tmp/access.json' EXIT
[ "$MINIO_ACCESS_KEY" != goddess-backup ]
[ "$MINIO_ACCESS_KEY" != goddess-upload ]
echo "$MINIO_BUCKET" | grep -Eq '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'
[ "$MINIO_ACCESS_KEY" != "$MINIO_ROOT_USER" ]
mc alias set storage http://minio:9000 "$MINIO_ROOT_USER" "$(cat /run/secrets/minio_root)" >/dev/null
case "${1:-init}" in
  init)
    mc mb --ignore-existing "storage/$MINIO_BUCKET"
    mc anonymous set none "storage/$MINIO_BUCKET" ;;
  policy-only) ;;
  *) exit 2 ;;
esac
# minio-js checks for interrupted uploads before sending a multipart object.
cat > /tmp/access.json <<JSON
{"Version":"2012-10-17","Statement":[
  {"Effect":"Allow","Action":["s3:GetBucketLocation","s3:ListBucket","s3:ListBucketMultipartUploads"],"Resource":["arn:aws:s3:::$MINIO_BUCKET"]},
  {"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject","s3:AbortMultipartUpload","s3:ListMultipartUploadParts"],"Resource":["arn:aws:s3:::$MINIO_BUCKET/*"]}
]}
JSON
mc admin policy create storage goddess-media /tmp/access.json
[ "${1:-init}" != policy-only ] || exit 0
mc admin user add storage "$MINIO_ACCESS_KEY" "$(cat /run/secrets/minio_secret)" >/dev/null
mc admin policy attach storage goddess-media --user "$MINIO_ACCESS_KEY"
cat > /tmp/access.json <<JSON
{"Version":"2012-10-17","Statement":[
  {"Effect":"Allow","Action":["s3:GetBucketLocation"],"Resource":["arn:aws:s3:::$MINIO_BUCKET"]},
  {"Effect":"Allow","Action":["s3:GetObject"],"Resource":["arn:aws:s3:::$MINIO_BUCKET/originals/*","arn:aws:s3:::$MINIO_BUCKET/variants/*"]}
]}
JSON
mc admin policy create storage goddess-backup /tmp/access.json
mc admin user add storage goddess-backup "$(cat /run/secrets/minio_backup_secret)" >/dev/null
mc admin policy attach storage goddess-backup --user goddess-backup
# Retire the staging-only account on existing installations.
if mc admin user info storage goddess-upload >/dev/null 2>&1; then
  mc admin user disable storage goddess-upload
fi
