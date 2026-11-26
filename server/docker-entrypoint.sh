#!/bin/sh
# Kyra container startup.
#
# Migrations run HERE rather than at image build time, because the PostgreSQL
# database is only reachable once its container is up. `migrate deploy` is idempotent
# and never resets data, so it is safe on every start.
set -e

echo "[kyra] applying database migrations…"
npx prisma migrate deploy

# Demo data is opt-in — never seed a production database automatically,
# since seeding deletes everything first.
if [ "${SEED_ON_START}" = "true" ]; then
  echo "[kyra] SEED_ON_START=true — reseeding sample data (this erases existing rows)"
  node prisma/seed.js
fi

exec "$@"
