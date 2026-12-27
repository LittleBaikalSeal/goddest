FROM node:24.14.0-trixie-slim@sha256:8c8f12cedb96c3b59642cf30d713943c2b223990c9919b96a141681f62e6e292 AS base
WORKDIR /srv/backend

FROM base AS frontend
WORKDIR /srv/frontend
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY shared /srv/shared
COPY frontend ./
ARG PUBLIC_ONLY=0
RUN npm run build

FROM base AS backend
COPY backend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY shared /srv/shared
COPY backend ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends chromium ffmpeg postgresql-client ca-certificates \
    && rm -rf /var/lib/apt/lists/* && mkdir storage && chown node:node storage
RUN install -d -m 0700 -o node -g node /srv/media-tmp
COPY --from=backend /srv/backend/node_modules ./node_modules
COPY --from=backend /srv/backend/dist ./dist
COPY --from=frontend /srv/frontend/src/features/admin/help/pages/history.md ./dist/history.md
COPY --from=backend /srv/backend/package.json ./
COPY --from=backend /srv/backend/migrations ./migrations
COPY --from=backend /srv/shared /srv/shared
COPY --from=frontend /srv/frontend/dist /srv/frontend/dist
ENV NODE_ENV=production REVIEWS_CHROMIUM_PATH=/usr/bin/chromium
USER node
CMD ["node", "dist/index.js"]
