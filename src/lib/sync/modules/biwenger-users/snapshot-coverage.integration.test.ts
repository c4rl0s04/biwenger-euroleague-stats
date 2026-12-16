import * as scheduled from '@/features/provider/server';
import { expect, it, vi } from 'vitest';
import { biwengerProviderClient, createBiwengerProviderClient } from '@/features/provider/server';
import { startDisposablePostgres } from '../../../../../scripts/db/disposable-postgres';
import { runMigrations } from '../../../../../scripts/db/migrate';
import * as cli from '../../../db/cli';
import { createEuroleagueClient } from '../../../api/euroleague/runtime';
import { SyncManager } from '../../manager';
import { PIPELINE } from '../../pipeline';
import { syncData } from '../../index';

it.runIf(process.env.RUN_SYNC_MODULE_DB_TESTS === 'true')(
  'retains memberships and listings after HTTP 200 failures with plausible data',
  async () => {
    const local = await startDisposablePostgres();
    try {
      await runMigrations(local.pool);
      const season = '2026-27';
      vi.stubEnv('SEASON_ID', season);
      vi.stubEnv('EUROLEAGUE_SEASON_CODE', 'E2026');
      vi.stubEnv('BIWENGER_LEAGUE_ID', '910');
      vi.stubEnv('BIWENGER_USER_ID', '1');
      vi.stubEnv('BIWENGER_TOKEN', 'fixture-token');
      await local.pool.query(`
        UPDATE seasons SET status='frozen', is_sync_enabled=false WHERE id='2025-26';
        INSERT INTO seasons (id, name, status, starts_at, is_sync_enabled, source_league_id, euroleague_code)
        VALUES ('2026-27','Test','active','2026-09-01',true,'910','E2026');
        INSERT INTO players (id, name) VALUES (88,'Test');
        INSERT INTO player_seasons (season_id, player_id) VALUES ('2026-27',88);
      `);
      const createPool = cli.createCliPool;
      vi.spyOn(cli, 'createCliPool').mockImplementation(() =>
        createPool({ env: { DATABASE_URL: local.connectionString } })
      );
      const members = [
        { id: 1, name: 'A', teamSize: 0 },
        { id: 2, name: 'B', teamSize: 1 },
      ];
      let success = true;
      let truncated = false;
      let privateMarket = false;
      const provider = createBiwengerProviderClient({
        defaultDelayRange: [0, 0],
        fetchFn: async (url) => {
          const { pathname: path, searchParams } = new URL(String(url));
          if (
            path.endsWith('/league/910') &&
            (searchParams.get('fields') !== 'id,users(id),standings' ||
              searchParams.get('include') !== 'all')
          )
            throw new Error('Missing membership projection');
          if (path.includes('/user/') && searchParams.get('fields') !== 'id,players')
            throw new Error('Missing identity projection');
          if (path.endsWith('/account')) return Response.json({ data: { version: '1' } });
          if (path.endsWith('/league/910'))
            return Response.json({
              success,
              detail: 'private-fixture',
              data: {
                id: 910,
                users: truncated ? [{ id: 1 }] : [{ id: 2 }, { id: 1 }],
                standings: success && !truncated ? members : members.slice(0, 1),
              },
            });
          if (path.endsWith('/market'))
            return Response.json({
              success,
              private: privateMarket,
              data: { sales: success && !truncated ? [{ player: 88, price: 100 }] : [] },
            });
          if (path.includes('/user/')) return Response.json({ data: { id: 1, players: [] } });
          throw new Error('Unexpected request');
        },
      });
      vi.spyOn(biwengerProviderClient, 'query').mockImplementation(provider.query.bind(provider));
      const run = (step: string) =>
        syncData(['--mode=bootstrap', '--season=' + season, '--step=' + step]);
      expect(await run('biwenger-users')).toBe(0);
      expect(await run('biwenger-market')).toBe(0);
      await local.pool.query(
        "UPDATE player_seasons SET owner_id='2' WHERE season_id='2026-27' AND player_id=88"
      );
      truncated = true;
      // Unknown coverage cannot clear the market, even without an explicit partial flag.
      expect(await run('biwenger-market')).toBe(2);
      privateMarket = true;
      const blocked = [
        await run('biwenger-users'),
        await run('biwenger-market'),
        await run('biwenger-squads'),
      ];
      expect(blocked).toEqual([2, 2, 2]);
      success = false;
      const exits = [await run('biwenger-users'), await run('biwenger-market')];
      const log = vi.fn();
      const manager = new SyncManager({
        seasonId: season,
        runtime: { db: local.pool, euroleague: createEuroleagueClient() },
        writer: { log, error: log },
      });
      for (const step of PIPELINE) {
        if (['biwenger-users', 'biwenger-squads'].includes(step.id)) manager.addStep(step);
      }
      const result = await manager.run();
      expect(result.status).toBe('failed');
      expect(result.steps).toMatchObject([
        {
          stepId: 'biwenger-users',
          status: 'failed',
          reason: 'prepare',
          proposed: {},
          committed: {},
        },
        { stepId: 'biwenger-squads', status: 'blocked', reason: 'biwenger-users', phases: [] },
      ]);
      expect(manager.context.completeOwnershipSeason).toBeUndefined();
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-fixture');
      const saved = await local.pool.query(`
        SELECT (SELECT count(*)::int FROM user_seasons WHERE season_id='2026-27' AND status='active') AS active,
               (SELECT count(*)::int FROM market_listings WHERE season_id='2026-27' AND player_id=88) AS listings,
               (SELECT owner_id FROM player_seasons WHERE season_id='2026-27' AND player_id=88) AS owner
      `);
      expect({ exits, ...saved.rows[0] }).toEqual({
        exits: [1, 1],
        active: 2,
        listings: 1,
        owner: '2',
      });
      success = true;
      privateMarket = false;
      // Only a trusted adapter can provide a verified terminal observation.
      vi.spyOn(scheduled, 'readScheduledSnapshot').mockImplementation(
        async (read, verifiedScope) => ({ payload: await read(), verifiedScope })
      );
      expect(await run('biwenger-squads')).toBe(2);
      expect(await run('biwenger-users')).toBe(0);
      expect(
        (
          await local.pool.query(
            "SELECT user_id FROM user_seasons WHERE season_id='2026-27' AND status='active'"
          )
        ).rows
      ).toEqual([{ user_id: '1' }]);
      expect(await run('biwenger-squads')).toBe(0);
      expect(await run('biwenger-market')).toBe(0);
      expect(await run('biwenger-market')).toBe(0);
      expect(
        (await local.pool.query("SELECT player_id FROM market_listings WHERE season_id='2026-27'"))
          .rows
      ).toEqual([]);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await local.cleanup();
    }
  },
  60000
);
