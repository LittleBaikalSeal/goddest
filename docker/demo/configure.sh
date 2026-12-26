#!/bin/sh
# On an empty VPS project only. Never copy a developer's .env.
set -eu
cd "$(dirname "$0")/../.."
test ! -e .env
test -n "${1:?public IPv4}"
./docker/create-env.sh
printf '\nAPP_IMAGE=goddess:demo91-public\nDEMO_HOST=%s\nDEMO_BIND=%s\n' "$1" "$1" >>.env
install -d -m 0700 access
install -d -m 0700 -o 1000 -g 1000 backups
docker/demo/compose config --quiet
