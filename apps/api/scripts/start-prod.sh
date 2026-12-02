#!/bin/sh
# Container entrypoint: apply migrations, seed demo data when SEED_DEMO=true, then start the API.
set -e
npx prisma migrate deploy
if [ "$SEED_DEMO" = "true" ]; then
  hospitals=$(node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.hospital.count().then(c=>{process.stdout.write(String(c));return p.\$disconnect()})")
  # seed.ts truncates every table first, so it may only ever run against an empty database.
  if [ "$hospitals" = "0" ]; then npx tsx prisma/seed.ts; fi
fi
exec node dist/main.js
