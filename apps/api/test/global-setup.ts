import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startEmbeddedPostgres, type EmbeddedPg } from '../scripts/embedded-pg';

declare global {
  var __MEDCORE_PG__: EmbeddedPg | undefined;
}

/** Fresh PostgreSQL per run (embedded) or the CI service DB, with all migrations applied. */
export default async function globalSetup() {
  let url = process.env.TEST_DATABASE_URL;
  if (!url) {
    const pg = await startEmbeddedPostgres({ dirName: '.pgdata-test', port: Number(process.env.TEST_PG_PORT ?? 54330), database: 'medcore_test', fresh: true });
    globalThis.__MEDCORE_PG__ = pg;
    url = pg.url;
  }
  execSync('npx prisma migrate deploy', { cwd: join(__dirname, '..'), env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  writeFileSync(join(__dirname, '.db-url'), url);
}
