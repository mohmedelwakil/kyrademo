/**
 * Kyra — one-time copy of the old SQLite database (prisma/dev.db) into PostgreSQL.
 *
 *   node --no-warnings prisma/tools/copy-sqlite-to-postgres.js [path/to/dev.db]
 *
 * DATABASE_URL in server/.env must point at the PostgreSQL database, already
 * migrated (npx prisma migrate deploy) and still empty. Every table is copied
 * in ONE transaction: either all rows arrive or none do. Foreign-key triggers
 * are paused inside that transaction (session_replication_role = replica, needs
 * a superuser such as `postgres`) because Branch and Commit reference each
 * other, then every row count is compared with the source.
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { PrismaClient, Prisma } from '@prisma/client';
import { generateConnectionCode } from '../../src/lib/connectionCode.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(process.argv[2] || path.join(here, '..', 'dev.db'));
const CHUNK = 500;

if (!/^postgres(ql)?:\/\//.test(process.env.DATABASE_URL || '')) {
  console.error('DATABASE_URL must be a PostgreSQL URL.');
  process.exit(1);
}

const sqlite = new DatabaseSync(sourcePath, { readOnly: true });
const prisma = new PrismaClient();
const models = Prisma.dmmf.datamodel.models;
const delegate = (name) => prisma[name[0].toLowerCase() + name.slice(1)];

/** SQLite stores Prisma DateTime as epoch milliseconds and Boolean as 0/1. */
function convert(value, type) {
  if (value === null || value === undefined) return null;
  switch (type) {
    case 'DateTime':
      return new Date(typeof value === 'number' || /^\d+$/.test(value) ? Number(value) : value);
    case 'Boolean':
      return value === 1 || value === true || value === '1' || value === 'true';
    case 'Int':
      return Number(value);
    case 'Float':
      return Number(value);
    default:
      return value; // String and enum values
  }
}

async function main() {
  for (const model of models) {
    const existing = await delegate(model.name).count();
    if (existing > 0) throw new Error(`PostgreSQL table "${model.name}" already has ${existing} rows; refusing to copy over it.`);
  }

  const plan = models.map((model) => {
    const columns = model.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum');
    const rows = sqlite.prepare(`SELECT * FROM "${model.name}"`).all();
    const data = rows.map((row) => {
      // Columns the old database never had (it predates a migration) are left out, so
      // PostgreSQL applies their defaults instead of receiving NULL.
      const out = Object.fromEntries(
        columns.filter((c) => c.name in row).map((c) => [c.name, convert(row[c.name], c.kind === 'enum' ? 'enum' : c.type)])
      );
      // Projects from before the extension migration have no connection code; give them one.
      if (model.name === 'Project' && !out.connectionCode) out.connectionCode = generateConnectionCode();
      return out;
    });
    return { model: model.name, data };
  });

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica');
      for (const { model, data } of plan) {
        const target = tx[model[0].toLowerCase() + model.slice(1)];
        for (let i = 0; i < data.length; i += CHUNK) await target.createMany({ data: data.slice(i, i + CHUNK) });
      }
    },
    { timeout: 120_000, maxWait: 10_000 }
  );

  let ok = true;
  for (const { model, data } of plan) {
    const copied = await delegate(model).count();
    const mark = copied === data.length ? 'ok' : 'MISMATCH';
    if (copied !== data.length) ok = false;
    console.log(`${model.padEnd(14)} ${String(data.length).padStart(5)} → ${String(copied).padStart(5)}  ${mark}`);
  }
  if (!ok) throw new Error('Row counts differ; see above.');
  console.log(`\nCopied ${plan.reduce((n, p) => n + p.data.length, 0)} rows from ${path.basename(sourcePath)} into PostgreSQL.`);
}

main()
  .catch((err) => {
    console.error(`\nCopy failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    sqlite.close();
    await prisma.$disconnect();
  });
