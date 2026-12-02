/* Runs the full API locally with zero infrastructure: embedded PostgreSQL 16 (persistent in
 * apps/api/.pgdata-dev), in-memory Redis and inline jobs. Usage: pnpm dev:local [--reseed] [--no-watch] */
import { execSync, spawn } from 'node:child_process';
import { join } from 'node:path';
import { startEmbeddedPostgres } from './embedded-pg';

const root = join(__dirname, '..');

async function main() {
  const port = Number(process.env.LOCAL_PG_PORT ?? 54329);
  const pg = await startEmbeddedPostgres({ dirName: '.pgdata-dev', port, database: 'medcore', fresh: process.argv.includes('--fresh') });
  const childEnv = {
    ...process.env,
    DATABASE_URL: pg.url,
    REDIS_URL: process.env.REDIS_URL ?? 'memory://',
    QUEUE_DRIVER: process.env.QUEUE_DRIVER ?? 'inline',
    NODE_ENV: process.env.NODE_ENV ?? 'development',
  };
  const run = (cmd: string) => execSync(cmd, { cwd: root, stdio: 'inherit', env: childEnv });

  run('npx prisma migrate deploy');
  const needsSeed = process.argv.includes('--reseed') || execSync(
    `npx tsx -e "const{PrismaClient}=require('@prisma/client');new PrismaClient().hospital.count().then(c=>{process.stdout.write(String(c));process.exit(0)})"`,
    { cwd: root, env: childEnv },
  ).toString().trim() === '0';
  if (needsSeed) run('npx tsx prisma/seed.ts');

  const api = spawn('npx', process.argv.includes('--no-watch') ? ['nest', 'start'] : ['nest', 'start', '--watch'], {
    cwd: root,
    env: childEnv,
    stdio: 'inherit',
    shell: true,
  });
  const shutdown = async () => {
    // On Windows the shell-spawned nest process is a grandchild; kill the whole tree.
    if (process.platform === 'win32' && api.pid) execSync(`taskkill /PID ${api.pid} /T /F`, { stdio: 'ignore' });
    else api.kill();
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  api.on('exit', async (code) => {
    await pg.stop().catch(() => undefined);
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
