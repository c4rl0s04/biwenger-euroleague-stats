import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startDisposablePostgres,
  type DisposablePostgres,
} from '../../../../scripts/db/disposable-postgres';
import { runMigrations } from '../../../../scripts/db/migrate';
import { repairPlayerPrices } from './player-price-repair';

describe.runIf(process.env.RUN_SYNC_MODULE_DB_TESTS === 'true')(
  'player price repair in PostgreSQL',
  () => {
    let local: DisposablePostgres;
    const season = '2026-27';
    const historical = '2025-26';
    beforeAll(async () => {
      local = await startDisposablePostgres();
      await runMigrations(local.pool);
      await local.pool.query(`
      UPDATE seasons SET status = 'frozen', is_sync_enabled = false WHERE id = '2025-26';
      INSERT INTO seasons (id, name, status, starts_at, is_sync_enabled)
      VALUES ('2026-27', 'Fixture', 'active', '2026-09-01', true)
      ON CONFLICT (id) DO UPDATE SET status = 'active', is_sync_enabled = true;
      INSERT INTO players (id, name) VALUES (910001, 'Fixture player');
      INSERT INTO player_seasons (season_id, player_id, price)
      VALUES ('2025-26', 910001, 25), ('2026-27', 910001, 99);
      INSERT INTO market_values (season_id, player_id, date, price)
      VALUES ('2025-26', 910001, '2025-09-01', 50), ('2026-27', 910001, '2026-09-01', 100);
    `);
    }, 120000);

    afterAll(async () => local?.cleanup());

    it('repairs only the active season and refuses a contested lock', async () => {
      await expect(repairPlayerPrices(local.pool, historical)).rejects.toThrow('active');
      const client = await local.pool.connect();
      try {
        await client.query('SELECT pg_advisory_lock(823744)');
        await expect(repairPlayerPrices(local.pool, season)).rejects.toThrow('already running');
      } finally {
        await client.query('SELECT pg_advisory_unlock(823744)');
        client.release();
      }

      expect(await repairPlayerPrices(local.pool, season)).toMatchObject([
        { id: 910001, latest_price: 100 },
      ]);
      expect(await repairPlayerPrices(local.pool, season)).toEqual([]);
      const prices = await local.pool.query(
        'SELECT season_id, price FROM player_seasons WHERE player_id = 910001 ORDER BY season_id'
      );
      expect(prices.rows).toEqual([
        { season_id: historical, price: 25 },
        { season_id: season, price: 100 },
      ]);
    });
  }
);
