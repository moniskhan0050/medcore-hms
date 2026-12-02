import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

interface PgServer {
  initialise(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  createDatabase(name: string): Promise<void>;
}
type PgCtor = new (opts: {
  databaseDir: string;
  user: string;
  password: string;
  port: number;
  persistent: boolean;
  initdbFlags: string[];
  onLog: (m: unknown) => void;
  onError: (m: unknown) => void;
}) => PgServer;

// embedded-postgres is ESM-only; Node ≥22 can require() it from CommonJS (tests + scripts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EmbeddedPostgres = (require('embedded-postgres') as { default: PgCtor }).default;

export interface EmbeddedPg {
  url: string;
  stop: () => Promise<void>;
}

/**
 * Boots a real PostgreSQL 16 server from the embedded-postgres npm binaries.
 * Used by integration tests and `pnpm dev:local` so no Docker/Postgres install is needed.
 */
export async function startEmbeddedPostgres(opts: {
  dirName: string;
  port: number;
  database: string;
  fresh?: boolean;
}): Promise<EmbeddedPg> {
  const databaseDir = join(__dirname, '..', opts.dirName);
  if (opts.fresh && existsSync(databaseDir)) rmSync(databaseDir, { recursive: true, force: true });
  const needsInit = !existsSync(join(databaseDir, 'PG_VERSION'));
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password: 'postgres',
    port: opts.port,
    persistent: !opts.fresh,
    // Windows initdb defaults to WIN1252; force UTF-8 like the production postgres image.
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
    onError: () => undefined,
  });
  if (needsInit) await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase(opts.database);
  } catch {
    // database already exists in a persistent data dir
  }
  return {
    url: `postgresql://postgres:postgres@localhost:${opts.port}/${opts.database}?connection_limit=20`,
    stop: () => pg.stop(),
  };
}
