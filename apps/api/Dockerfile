# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl && corepack enable
WORKDIR /repo

FROM base AS deps
RUN apk add --no-cache python3 make g++
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/types/package.json packages/types/
RUN pnpm install --frozen-lockfile --filter api... --filter medcore-hms

FROM deps AS builder
COPY tsconfig.base.json ./
COPY packages/types packages/types
COPY apps/api apps/api
RUN pnpm --filter @medcore/types build && pnpm --filter api build

FROM base AS runner
# Chromium for Puppeteer prescription / lab-report PDFs.
RUN apk add --no-cache chromium nss freetype harfbuzz ttf-freefont ca-certificates
ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
COPY --from=builder /repo /repo
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
WORKDIR /repo/apps/api
EXPOSE 3001
CMD ["sh", "scripts/start-prod.sh"]
