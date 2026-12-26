#!/bin/bash
# Run from the repository root. Never send the checkout or a local .env.
set -euo pipefail
umask 077
out=${1:?new staging directory}
mkdir "$out"
docker build --build-arg PUBLIC_ONLY=1 -t goddess:demo-build .
docker run --network none --rm goddess:demo-build sh -ec '
  cd /srv
  test ! -e frontend/dist/admin
  tar cf - frontend/dist backend/dist backend/migrations backend/package.json shared/*.mjs
' | tar xf - -C "$out"
cp backend/package-lock.json "$out/backend/"
cp docker/demo/Dockerfile "$out/"
