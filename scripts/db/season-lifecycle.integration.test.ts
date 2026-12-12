import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startDisposablePostgres, type DisposablePostgres } from './disposable-postgres';
import { withSeasonLifecycleLock } from './season-lifecycle';

describe.runIf(process.env.RUN_SYNC_LOCK_DB_TESTS === 'true')(
  'season lifecycle transaction locks',
  () => {
    let local: DisposablePostgres;

    beforeAll(async () => {
      local = await startDisposablePostgres();
    }, 30000);

    afterAll(async () => local?.cleanup());

    it('holds both sync keys on one backend and releases them on commit or rollback', async () => {
      const keys = [823744, 823745];
      const contender = await local.pool.connect();
      try {
        const checkKeys = async (available: boolean) => {
          for (const key of keys) {
            expect(
              (await contender.query('SELECT pg_try_advisory_lock($1) AS locked', [key])).rows[0]
                .locked
            ).toBe(available);
            if (available) {
              expect(
                (await contender.query('SELECT pg_advisory_unlock($1) AS unlocked', [key])).rows[0]
                  .unlocked
              ).toBe(true);
            }
          }
        };
        await withSeasonLifecycleLock(local.pool, async (client) => {
          const backend = () => client.query('SELECT pg_backend_pid() AS pid');
          const before = (await backend()).rows[0].pid;
          await checkKeys(false);
          expect((await backend()).rows[0].pid).toBe(before);
        });
        await checkKeys(true);

        await expect(
          withSeasonLifecycleLock(local.pool, async () => {
            await checkKeys(false);
            throw new Error('forced rollback');
          })
        ).rejects.toThrow('forced rollback');
        await checkKeys(true);

        await contender.query('SELECT pg_advisory_lock($1)', [keys[1]]);
        let wrote = false;
        await expect(
          withSeasonLifecycleLock(local.pool, async () => {
            wrote = true;
          })
        ).rejects.toThrow('823745 is unavailable');
        expect(wrote).toBe(false);
        await contender.query('SELECT pg_advisory_unlock($1)', [keys[1]]);
        await checkKeys(true);
      } finally {
        contender.release(true);
      }
    });
  }
);
