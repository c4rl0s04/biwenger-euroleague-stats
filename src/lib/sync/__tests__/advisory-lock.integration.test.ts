import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startDisposablePostgres,
  type DisposablePostgres,
} from '../../../../scripts/db/disposable-postgres';
import { acquireAdvisoryLock } from '../advisory-lock';

const exec = promisify(execFile);

// Creates a new loopback cluster; never reads application database credentials.
describe.skipIf(process.env.RUN_SYNC_LOCK_DB_TESTS !== 'true')(
  'sync lock PostgreSQL sessions',
  () => {
    let local: DisposablePostgres;
    beforeAll(async () => {
      local = await startDisposablePostgres();
    }, 120000);
    afterAll(async () => {
      await local?.cleanup();
    });

    it('excludes another session until the owner releases its lock', async () => {
      const first = await acquireAdvisoryLock(local.pool, 823744, 'first');
      expect(first.acquired).toBe(true);
      try {
        const second = await acquireAdvisoryLock(local.pool, 823744, 'second');
        expect(second.acquired).toBe(false);
        await second.release();
      } finally {
        await first.release();
      }
      const retry = await acquireAdvisoryLock(local.pool, 823744, 'retry');
      try {
        expect(retry.acquired).toBe(true);
      } finally {
        await retry.release();
      }
    });

    it('returns exit code 75 for a contended CLI run and preserves the preview exit code', async () => {
      const cwd = await mkdtemp(join(tmpdir(), 'sync-lock-cli-'));
      const owner = await acquireAdvisoryLock(local.pool, 823744, 'owner');
      try {
        expect(owner.acquired).toBe(true);
        const run = (...args: string[]) =>
          exec(
            process.execPath,
            [
              '--conditions=react-server',
              '--import',
              import.meta.resolve('tsx'),
              resolve('src/lib/sync/index.ts'),
              ...args,
            ],
            {
              cwd,
              env: {
                NODE_ENV: 'production',
                DATABASE_URL: local.connectionString,
                TSX_TSCONFIG_PATH: resolve('tsconfig.json'),
                BIWENGER_TOKEN: 'disposable-test-token',
                BIWENGER_USER_ID: '1',
              },
              timeout: 7000,
            }
          );

        await expect(run('--mode=routine')).rejects.toMatchObject({
          code: 75,
          stdout: expect.stringContaining('lock_unavailable'),
        });
        await expect(
          run('--step=euroleague-master-data', '--preview-player-mappings')
        ).rejects.toMatchObject({
          code: 1,
          stdout: expect.stringContaining('lock_unavailable'),
        });
      } finally {
        await owner.release();
        await rm(cwd, { recursive: true, force: true });
      }
    }, 15000);

    it('destroys the locked session when unlocking fails so a later worker can acquire it', async () => {
      const lock = await acquireAdvisoryLock(
        {
          connect: async () => {
            const client = await local.pool.connect();
            return {
              query: async (sql: string, params?: unknown[]) => {
                if (sql.includes('pg_advisory_unlock')) throw new Error('synthetic unlock failure');
                return client.query(sql, params);
              },
              release: (destroy?: boolean) => client.release(destroy),
            };
          },
        },
        823744,
        'broken-unlock'
      );
      expect(lock.acquired).toBe(true);
      await lock.release();
      // PostgreSQL processes the closed socket asynchronously.
      await expect
        .poll(async () => {
          const retry = await acquireAdvisoryLock(local.pool, 823744, 'retry');
          await retry.release();
          return retry.acquired;
        })
        .toBe(true);
    });
  }
);
