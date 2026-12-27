# The build context contains only compiled output from the production image,
# shared runtime modules, migrations and the backend package/lock files.
FROM node:24.14.0-trixie-slim@sha256:8c8f12cedb96c3b59642cf30d713943c2b223990c9919b96a141681f62e6e292
WORKDIR /srv/backend
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client-17 ca-certificates chromium ffmpeg \
    && rm -rf /var/lib/apt/lists/*
RUN install -d -m 0700 -o node -g node /srv/media-tmp /srv/backend/storage
COPY --chown=node:node backend/package*.json ./
RUN npm ci --omit=dev --no-fund --no-audit && npm cache clean --force
COPY --chown=node:node backend/dist ./dist
COPY --chown=node:node backend/migrations ./migrations
COPY --chown=node:node shared /srv/shared
COPY --chown=node:node frontend/dist /srv/frontend/dist
ENV NODE_ENV=production REVIEWS_CHROMIUM_PATH=/usr/bin/chromium
USER node
CMD ["node", "dist/index.js"]
