import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startDisposablePostgres,
  type DisposablePostgres,
} from '../../../../../scripts/db/disposable-postgres';
import { runMigrations } from '../../../../../scripts/db/migrate';
import { readInitialSquads, replaceInitialSquads } from '../../../db/mutations/initial-squads';
import { replaceLineupSnapshot } from '../../../db/mutations/lineups';

describe.runIf(process.env.RUN_SYNC_MODULE_DB_TESTS === 'true')(
  'sync module PostgreSQL writes',
  () => {
    let local: DisposablePostgres;
    const season = '2026-27';
    const historical = '2025-26';
    const prior = [{ user_id: '791', player_id: 910001, price: 99 }];
    beforeAll(async () => {
      local = await startDisposablePostgres();
      await runMigrations(local.pool);
      await local.pool.query(`
      UPDATE seasons SET status = 'frozen', is_sync_enabled = false WHERE id = '2025-26';
      INSERT INTO seasons (id, name, status, starts_at, is_sync_enabled)
      VALUES ('2026-27', 'Fixture', 'active', '2026-09-01', true)
      ON CONFLICT (id) DO UPDATE SET status = 'active', is_sync_enabled = true;
      INSERT INTO users (id, name) VALUES ('791', 'Fixture manager');
      INSERT INTO user_seasons (season_id, user_id, name, status)
      VALUES ('2025-26', '791', 'Former manager', 'inactive'),
             ('2026-27', '791', 'Active manager', 'active');
      INSERT INTO players (id, name) VALUES (910001, 'Fixture player');
      INSERT INTO player_seasons (season_id, player_id, price)
      VALUES ('2025-26', 910001, 25), ('2026-27', 910001, 99);
      INSERT INTO initial_squads (season_id, user_id, player_id, price)
      VALUES ('2025-26', '791', 910001, 25), ('2026-27', '791', 910001, 99);
    `);
    }, 120000);

    afterAll(async () => local?.cleanup());

    it('retains the saved snapshot after a failed insert or a stale comparison', async () => {
      const apply = (rows: typeof prior, expected = prior) =>
        replaceInitialSquads(local.pool, season, rows, expected);

      await expect(apply([{ ...prior[0], user_id: 'no-such-manager' }])).rejects.toThrow();
      expect(await readInitialSquads(local.pool, season)).toEqual(prior);
      expect(await apply([{ ...prior[0], price: 100 }], [])).toBe(false);
      expect(await readInitialSquads(local.pool, season)).toEqual(prior);
      expect(await apply([{ ...prior[0], price: 100 }])).toBe(true);
      expect(await readInitialSquads(local.pool, season)).toEqual([{ ...prior[0], price: 100 }]);
      expect(await readInitialSquads(local.pool, historical)).toEqual([{ ...prior[0], price: 25 }]);
    });

    it('keeps lineup and results atomic and preserves an inactive historical membership', async () => {
      const row = {
        user_id: '791',
        player_id: 910001,
        round_id: 1,
        round_name: 'Jornada 1',
        is_captain: true,
        role: 'titular',
      };
      const result = {
        user_id: '791',
        round_id: 1,
        round_name: 'Jornada 1',
        points: 15,
        participated: true,
        alineacion: '5+1',
      };
      const user = { id: '791', name: 'Historical name from the round' };
      await replaceLineupSnapshot(local.pool, historical, '791', 1, [row], result, user);
      await expect(
        replaceLineupSnapshot(
          local.pool,
          historical,
          '791',
          1,
          [{ ...row, player_id: 1.5 }],
          { ...result, points: 90 },
          user
        )
      ).rejects.toThrow();
      const saved = await local.pool.query(`
      SELECT us.status, us.name, r.points, l.player_id
      FROM user_seasons us JOIN user_rounds r USING (season_id, user_id)
      JOIN lineups l USING (season_id, user_id, round_id)
      WHERE us.season_id = '2025-26' AND us.user_id = '791'
    `);
      expect(saved.rows).toEqual([
        { status: 'inactive', name: 'Former manager', points: 15, player_id: 910001 },
      ]);
    });
  }
);
