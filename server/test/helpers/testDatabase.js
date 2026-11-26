/**
 * Kyra — per-suite PostgreSQL test databases.
 *
 * Every test file gets its own PostgreSQL schema (test_<name>) inside the
 * database named by TEST_DATABASE_URL, or by DATABASE_URL in server/.env when
 * that is not set. The schema is dropped and rebuilt from the real migrations
 * at the start of each run, so suites never see each other's rows and never
 * touch the application's own `public` schema.
 *
 *   const resetTestDatabase = useTestDatabase('matrix');   // before importing src/
 *   before(() => { resetTestDatabase(); ... });
 */
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const serverRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Point DATABASE_URL at this suite's schema. Must run before src/ is imported.
 * @param {string} name short suite name, e.g. "matrix"
 * @returns {() => void} drops and re-migrates the suite's schema
 */
export function useTestDatabase(name) {
  dotenv.config({ path: path.join(serverRoot, '.env') });
  const base = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '';
  if (!/^postgres(ql)?:\/\//.test(base)) {
    throw new Error('Tests need a PostgreSQL connection: set DATABASE_URL (or TEST_DATABASE_URL) in server/.env');
  }
  const schema = `test_${name.replace(/[^a-z0-9_]/gi, '_').toLowerCase()}`;
  const url = new URL(base);
  url.searchParams.set('schema', schema);
  process.env.DATABASE_URL = url.toString();

  return function resetTestDatabase() {
    const env = { ...process.env };
    execSync('npx prisma db execute --stdin --schema prisma/schema.prisma', {
      cwd: serverRoot,
      env,
      input: `DROP SCHEMA IF EXISTS "${schema}" CASCADE;`,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    // migrate deploy (not db push) so every run also exercises the real migrations.
    execSync('npx prisma migrate deploy', { cwd: serverRoot, env, stdio: 'pipe' });
  };
}
