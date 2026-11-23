#!/bin/sh
# Kyra container startup.
#
# Migrations run HERE rather than at image build time: the database lives on a
# mounted volume, so a schema baked into the image would be hidden by the mount
# and an existing volume would never be upgraded. `migrate deploy` is idempotent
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
