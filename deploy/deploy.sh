#!/bin/sh
# Health-gated release on the EC2 host (run by the CI `deploy` job over SSH):
#   ECR_REGISTRY=<acct>.dkr.ecr.<region>.amazonaws.com sh deploy/deploy.sh v1.2.0
# Pulls the tagged images, swaps api + web, and only records the release once /api/health
# answers; otherwise it restores the previous tag. Postgres, Redis and nginx keep running.
# Note: migrations run forward-only on api start (prisma migrate deploy) — keep them backward
# compatible so a rollback to the previous image still works against the migrated schema.
set -eu

TAG="${1:?usage: deploy.sh <release-tag>}"
: "${ECR_REGISTRY:?set ECR_REGISTRY}"
cd "${APP_DIR:-/opt/medcore}"
PREV="$(cat .release 2>/dev/null || true)"

use() {
  export API_IMAGE="$ECR_REGISTRY/medcore-api:$1" WEB_IMAGE="$ECR_REGISTRY/medcore-web:$1"
}

healthy() {
  for _ in $(seq 1 30); do
    if docker compose exec -T api wget -qO- http://localhost:3001/api/health >/dev/null 2>&1; then return 0; fi
    sleep 5
  done
  return 1
}

use "$TAG"
docker compose pull api web
docker compose up -d --no-build --no-deps api web

if healthy; then
  echo "$TAG" > .release
  docker image prune -f >/dev/null
  echo "Released $TAG"
  exit 0
fi

echo "Health check failed for $TAG" >&2
if [ -n "$PREV" ]; then
  echo "Rolling back to $PREV" >&2
  use "$PREV"
  docker compose up -d --no-build --no-deps api web
fi
exit 1
