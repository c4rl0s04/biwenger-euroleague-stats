import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../../db/schema';
import { createSellerOwnershipRepository, publishDeparture } from '@/features/ownership/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { biwengerProviderClient } from '@/features/provider/server';
import {
  startDisposablePostgres,
  type DisposablePostgres,
} from '../../../../scripts/db/disposable-postgres';
import { runMigrations } from '../../../../scripts/db/migrate';
import { createEuroleagueClient } from '../../api/euroleague/runtime';
import { mapEuroleagueBoxScoreRow } from '../../api/euroleague/box-score.mapper';
import type { EuroleagueScheduleGame } from '../../api/euroleague/types';
import { CONFIG } from '../../config';
import { PIPELINE, SYNC_STEP_IDS } from '../pipeline';
import { runSync } from '../run-sync';

describe.runIf(process.env.RUN_SYNC_MODULE_DB_TESTS === 'true')(
  'sync pipeline on PostgreSQL',
  () => {
    const season = '2026-27';
    const date = new Date('2026-10-01T18:00:00Z');
    const postponed = { id: 7010, name: 'Jornada 1 (aplazada)', status: 'finished' };
    const round = { id: 7001, name: 'Jornada 1', status: 'finished' };
    const endpoints = CONFIG.ENDPOINTS.BIWENGER;
    const providerLeague = '910';
    const managerId = '791';
    const officialGameCode = 901;
    const portraitUrl = 'https://example.test/nick.png';
    let local: DisposablePostgres;

    beforeAll(async () => {
      local = await startDisposablePostgres();
      await runMigrations(local.pool);
      vi.stubEnv('SEASON_ID', season);
      vi.stubEnv('EUROLEAGUE_SEASON_CODE', 'E2026');
      vi.stubEnv('BIWENGER_LEAGUE_ID', providerLeague);
      vi.stubEnv('BIWENGER_USER_ID', managerId);
      vi.stubEnv('BIWENGER_TOKEN', 'fixture-token');
      await local.pool.query(`
      UPDATE seasons SET status = 'frozen', is_sync_enabled = false WHERE id = '2025-26';
      INSERT INTO seasons (id, name, status, starts_at, is_sync_enabled, source_league_id, euroleague_code)
      VALUES ('2026-27', 'Fixture', 'active', '2026-09-01', true, '910', 'E2026');
      INSERT INTO official_player_mappings
        (season_id, provider, provider_player_code, provider_name, provider_team_code, image_url, raw_payload, status, match_method, confidence)
      VALUES ('2026-27', 'euroleague_advanced', 'P015244', 'SMITH JR, NICK', 'MAD',
        '${portraitUrl}', '{"website_image":{"source":"euroleague_website"}}', 'review_required', 'unresolved', 0);
    `);
    }, 120000);

    afterAll(async () => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await local?.cleanup();
    });

    it('runs all 15 real steps, reuses persisted prerequisites and replays without changing fantasy points', async () => {
      const nick = 42134;
      const powell = 910002;
      const extras = [910010, 910011, 910012];
      const competition = {
        data: {
          teams: { 9101: { name: 'Real Madrid' }, 9102: { name: 'Barcelona' } },
          players: {
            ...Object.fromEntries(
              extras.map((id) => [
                id,
                { name: 'Reserve ' + id, teamID: 9101, position: 1, price: 2000000 },
              ])
            ),
            [nick]: { name: 'SMITH JR.', teamID: 9101, position: 1, price: 2500000 },
            [powell]: { name: 'Dwight Powell', teamID: 9102, position: 1, price: 3000000 },
          },
          rounds: [postponed, round],
        },
      };
      const game = {
        id: officialGameCode,
        date: date.getTime() / 1000,
        home: { id: 9101, reports: [{ player: { id: nick }, points: 0 }] },
        away: { id: 9102, reports: [{ player: { id: powell }, points: 15 }] },
      };
      const lookup = new Map<string, unknown>([
        [endpoints.COMPETITION_DATA, competition],
        ...extras.map((id): [string, unknown] => [
          endpoints.PLAYER_DETAILS(id),
          { data: { id, prices: [[260901, 2000000]] } },
        ]),
        [
          endpoints.PLAYER_DETAILS(nick),
          { data: { id: nick, country: 'US', height: 190, prices: [[260901, 2500000]] } },
        ],
        [endpoints.PLAYER_DETAILS(powell), { data: { id: powell, prices: [[260901, 3000000]] } }],
        [
          endpoints.ROUND_GAMES(round.id),
          {
            data: {
              games: [
                { ...game, home: { ...game.home, reports: [{ player: { id: nick }, points: 8 }] } },
              ],
            },
          },
        ],
        [endpoints.ROUND_GAMES(postponed.id), { data: { games: [game] } }],
        [
          endpoints.ROUND_LEAGUE(postponed.id),
          {
            data: {
              round: {
                standings: [
                  {
                    id: managerId,
                    name: 'Manager',
                    lineup: {
                      players: [nick, powell, ...extras],
                      captain: nick,
                      points: 15,
                      count: true,
                    },
                  },
                ],
              },
            },
          },
        ],
        [
          endpoints.LEAGUE_STANDINGS(providerLeague),
          {
            data: {
              id: providerLeague,
              users: [{ id: managerId }],
              standings: [{ id: managerId, name: 'Manager', teamSize: 2 }],
            },
          },
        ],
        [
          endpoints.ROUND_LEAGUE(round.id),
          {
            data: {
              round: {
                standings: [
                  {
                    id: managerId,
                    name: 'Manager',
                    lineup: {
                      players: [nick, powell, ...extras],
                      captain: powell,
                      points: 23,
                      count: true,
                    },
                  },
                ],
              },
              fixtures: [{ tournament: { id: 41, name: 'Cup' } }],
            },
          },
        ],
        [
          endpoints.USER_PLAYERS(managerId),
          { data: { id: managerId, players: [{ id: nick }, { id: powell }] } },
        ],
        [
          endpoints.LEAGUE_BOARD(providerLeague, 0, 50),
          {
            data: [
              {
                type: 'roundFinished',
                date: game.date,
                content: {
                  round: { id: postponed.id, name: 'Round 1 (postponed)' },
                  results: [{ user: managerId, bonus: 400 }],
                },
              },
              {
                type: 'bettingPool',
                date: game.date,
                content: {
                  pool: {
                    round: postponed,
                    responses: [{ id: managerId, response: [1, 2], hits: 1 }],
                  },
                },
              },
              {
                type: 'transfer',
                date: game.date,
                content: [{ player: powell, amount: 3000000, to: { name: 'Manager' } }],
              },
            ],
          },
        ],
        [
          endpoints.MARKET(providerLeague),
          { data: { sales: [{ player: { id: nick }, user: { id: managerId }, price: 2500000 }] } },
        ],
        [
          '/tournaments/41',
          {
            data: {
              id: 41,
              name: 'Cup',
              phases: { league: { name: 'League' } },
              rounds: [{ type: 'league', fixtures: [{ id: 51, home: { id: managerId } }] }],
            },
          },
        ],
      ]);
      vi.spyOn(biwengerProviderClient, 'query').mockImplementation(async (endpoint) => {
        if (!lookup.has(endpoint)) throw new Error(`Unexpected fixture endpoint: ${endpoint}`);
        return lookup.get(endpoint) as never;
      });

      const euroleague = createEuroleagueClient();
      const schedule: EuroleagueScheduleGame = {
        gameCode: officialGameCode,
        gameId: 'E2026_901',
        seasonYear: 2026,
        roundNumber: 1,
        roundCode: 'RS',
        phase: 'Regular Season',
        homeTeamCode: 'MAD',
        awayTeamCode: 'BAR',
        homeTeamName: 'Real Madrid',
        awayTeamName: 'Barcelona',
        scheduledAt: date,
        arenaCode: 'MAD1',
        arenaName: 'Fixture arena',
        arenaCapacity: 1000,
        isDateConfirmed: true,
        isTimeConfirmed: true,
        isPlayed: true,
        raw: {},
      };
      const getSchedule = vi.spyOn(euroleague, 'getSchedule').mockResolvedValue([schedule]);
      vi.spyOn(euroleague, 'getStandings').mockResolvedValue([
        {
          roundNumber: 1,
          teamCode: 'MAD',
          teamName: 'Real Madrid',
          crestUrl: null,
          position: 1,
          gamesPlayed: 1,
          gamesWon: 1,
          gamesLost: 0,
          pointsFor: 80,
          pointsAgainst: 72,
          raw: {},
        },
      ]);
      vi.spyOn(euroleague, 'getPlayerProfiles').mockResolvedValue([
        {
          playerCode: 'P015244',
          playerName: 'SMITH JR, NICK',
          teamCode: 'MAD',
          teamName: 'Real Madrid',
          imageUrl: null,
          teamImageUrl: null,
          age: 22,
          raw: {},
        },
        {
          playerCode: 'P000901',
          playerName: 'POWELL, DWIGHT',
          teamCode: 'BAR',
          teamName: 'Barcelona',
          imageUrl: null,
          teamImageUrl: null,
          age: 35,
          raw: {},
        },
      ]);
      vi.spyOn(euroleague, 'getGameReport').mockResolvedValue({
        gameCode: officialGameCode,
        roundNumber: 1,
        phase: 'RS',
        homeTeamCode: 'MAD',
        awayTeamCode: 'BAR',
        homeScore: 80,
        awayScore: 72,
        scheduledAt: date,
        isPlayed: true,
        homeCrestUrl: null,
        awayCrestUrl: null,
        raw: {},
      });
      vi.spyOn(euroleague, 'getGameMetadata').mockResolvedValue(null);
      vi.spyOn(euroleague, 'getPlayByPlay').mockResolvedValue([]);
      vi.spyOn(euroleague, 'getShots').mockResolvedValue([]);
      const getBoxScore = vi.spyOn(euroleague, 'getPlayerBoxScore').mockResolvedValue([
        mapEuroleagueBoxScoreRow(
          {
            Player_ID: 'P015244',
            Player: 'SMITH JR, NICK',
            Team: 'MAD',
            Minutes: '12:00',
            Points: 8,
          },
          officialGameCode
        ),
      ]);
      const runtime = { db: local.pool, euroleague };

      const preview = await runSync(
        { mode: 'routine', season, step: 'euroleague-master-data', previewPlayerMappings: true },
        runtime
      );
      expect(preview.steps[0]).toMatchObject({ status: 'pending', counts: { pendingPlayers: 2 } });
      expect(
        (
          await local.pool.query(
            'SELECT COUNT(*)::int AS n FROM official_player_mappings WHERE season_id = $1',
            [season]
          )
        ).rows[0].n
      ).toBe(1);

      const bootstrap = await runSync({ mode: 'bootstrap', season }, runtime);
      expect(bootstrap.steps.map((step) => step.stepId)).toEqual(SYNC_STEP_IDS);
      expect(
        bootstrap.steps
          .map(({ stepId, status, reason }) => [stepId, status, reason])
          .filter(([, status]) =>
            ['failed', 'blocked', 'pending', 'conflict'].includes(String(status))
          )
      ).toEqual([]);
      expect(bootstrap.status).toBe('completed');
      const managerResults = await local.pool.query(
        'SELECT points, participated FROM user_rounds WHERE season_id = $1 AND round_id = $2 AND user_id = $3',
        [season, round.id, managerId]
      );
      expect(managerResults.rows).toEqual([{ points: 15, participated: true }]);

      expect(getSchedule).toHaveBeenCalledTimes(2);
      const getStats = async () =>
        (
          await local.pool.query(
            `SELECT p.player_id, o.provider_player_code, o.image_url, o.match_method, s.fantasy_points, s.points
       FROM player_seasons p JOIN official_player_mappings o USING (season_id, player_id)
       JOIN player_round_stats s USING (season_id, player_id)
       WHERE p.season_id = $1 ORDER BY p.player_id`,
            [season]
          )
        ).rows;
      const expected = [
        {
          player_id: nick,
          provider_player_code: 'P015244',
          image_url: portraitUrl,
          match_method: 'exact_surname_team',
          fantasy_points: 0,
          points: 8,
        },
        {
          player_id: powell,
          provider_player_code: 'P000901',
          image_url: null,
          match_method: 'exact_name_team',
          fantasy_points: 15,
          points: null,
        },
      ];
      expect(await getStats()).toEqual(expected);
      expect(
        (
          await local.pool.query(
            'SELECT player_id, price FROM initial_squads WHERE season_id = $1',
            [season]
          )
        ).rows
      ).toEqual([{ player_id: nick, price: 2500000 }]);

      const boardReplay = await runSync(
        { mode: 'bootstrap', season, step: 'biwenger-board' },
        runtime
      );
      expect(boardReplay.steps[0]).toMatchObject({
        status: 'unchanged',
        counts: { finances: 0, pools: 0 },
      });
      {
        const { syncData } = await import('../index');
        const cli = await import('../../db/cli');
        const runtimeFactory = await import('../../api/euroleague/runtime');
        const createPool = cli.createCliPool;
        const poolSpy = vi
          .spyOn(cli, 'createCliPool')
          .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
        const official = vi
          .spyOn(runtimeFactory, 'createEuroleagueClient')
          .mockReturnValue(euroleague);
        // groupRounds sorts source IDs, so swap the observations between aliases.
        const aliases = [round.id, postponed.id].map((id) => endpoints.ROUND_GAMES(id));
        const original = aliases.map((key) => lookup.get(key));
        const dates = [10, 15].map((day) => new Date(Date.UTC(2026, 9, day, 18)));
        const warnings = vi.spyOn((await import('../manager')).SyncManager.prototype, 'warn');
        getSchedule.mockResolvedValue(
          dates.map((scheduledAt, i) => ({
            ...schedule,
            scheduledAt,
            gameCode: 21 + i,
            gameId: 'E2026_' + (21 + i),
          }))
        );
        for (const order of [dates, [...dates].reverse()]) {
          warnings.mockClear();
          aliases.forEach((key, i) =>
            lookup.set(key, {
              data: { games: [{ ...game, id: 8, date: order[i].getTime() / 1000 }] },
            })
          );
          const exit = await syncData([
            '--mode=bootstrap',
            '--season=' + season,
            '--step=match-linking',
          ]);
          expect.soft({ exit, reasons: warnings.mock.calls.flat() }).toEqual({
            exit: 0,
            reasons: ['Round 7001: conflicting dates for fantasy game 8 (sources 7001, 7010).'],
          });
          expect(
            (
              await local.pool.query('SELECT official_game_code FROM matches WHERE season_id=$1', [
                season,
              ])
            ).rows
          ).toEqual([{ official_game_code: officialGameCode }]);
        }
        warnings.mockRestore();
        aliases.forEach((key, i) => lookup.set(key, original[i]));
        getSchedule.mockResolvedValue([schedule]);
        const run = vi.spyOn(await import('../run-sync'), 'runSync');
        await local.pool.query(
          'UPDATE player_seasons SET owner_id=NULL WHERE season_id=$1 AND player_id=$2',
          [season, nick]
        );
        expect(await syncData(['--mode=routine', '--season=' + season])).toBe(0);
        const cycle: Awaited<ReturnType<typeof runSync>> = await run.mock.results[0].value;
        const stored = (
          await local.pool.query(
            'SELECT owner_id FROM player_seasons WHERE season_id=$1 AND player_id=$2',
            [season, nick]
          )
        ).rows[0];
        expect({
          step: cycle.steps.find((step) => step.stepId === 'biwenger-squads')?.status,
          owner: stored.owner_id,
        }).toEqual({ step: 'updated', owner: managerId });
        run.mockRestore();
        official.mockRestore();
        poolSpy.mockRestore();
      }
      const routine = await runSync({ mode: 'routine', season }, runtime);
      expect(routine.status).toBe('completed');
      for (const id of ['biwenger-users', 'biwenger-squads', 'biwenger-market'])
        expect(routine.steps.find((step) => step.stepId === id)?.status).toBe('unchanged');
      expect(
        routine.steps.find(({ stepId }) => stepId === 'biwenger-fantasy-points')
      ).toMatchObject({
        status: 'unchanged',
        counts: { changed: 0 },
      });
      const lineupKey = endpoints.ROUND_LEAGUE(postponed.id);
      const scoresKey = endpoints.ROUND_GAMES(postponed.id);
      const savedLineups = lookup.get(lineupKey);
      const savedGames = lookup.get(scoresKey);
      for (const players of [[], [nick, null, null, null, null]]) {
        lookup.set(lineupKey, {
          data: {
            round: {
              standings: [
                { id: managerId, name: 'Manager', lineup: { players, count: true, points: 3 } },
              ],
            },
          },
        });
        const retained = await runSync(
          { mode: 'bootstrap', season, step: 'biwenger-lineups' },
          runtime
        );
        expect(retained.steps[0]).toMatchObject({ status: 'pending', counts: { changed: 0 } });
        const rows = await local.pool.query(
          'SELECT player_id, is_captain, points FROM lineups JOIN user_rounds USING(season_id,round_id,user_id) WHERE season_id=$1 AND round_id=$2',
          [season, round.id]
        );
        expect(rows.rows).toHaveLength(5);
        expect(rows.rows.find((row) => row.is_captain)).toMatchObject({
          player_id: nick,
          points: 15,
        });
      }
      lookup.set(lineupKey, savedLineups);
      lookup.set(scoresKey, { data: { games: [] } });
      const retainedScores = await runSync(
        { mode: 'routine', season, step: 'biwenger-fantasy-points' },
        runtime
      );
      expect(retainedScores.steps[0]).toMatchObject({ status: 'pending', counts: { changed: 0 } });
      expect(await getStats()).toEqual(expected);
      lookup.set(scoresKey, savedGames);
      {
        const { syncData } = await import('../index');
        const cli = await import('../../db/cli');
        const createPool = cli.createCliPool;
        const poolSpy = vi
          .spyOn(cli, 'createCliPool')
          .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
        vi.mocked(biwengerProviderClient.query).mockClear();
        expect(
          await syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-squads'])
        ).toBe(0);
        expect(biwengerProviderClient.query).toHaveBeenCalledWith(
          endpoints.USER_PLAYERS(managerId),
          expect.anything(),
          expect.objectContaining({ token: undefined, userId: undefined })
        );
        const runSquads = () =>
          syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-squads']);
        const owner = async () =>
          (
            await local.pool.query(
              'SELECT owner_id, xmin::text AS version FROM player_seasons WHERE season_id=$1 AND player_id=$2',
              [season, nick]
            )
          ).rows[0];
        const changeOwner = async (id: string | null) =>
          local.pool.query(
            'UPDATE player_seasons SET owner_id=$3 WHERE season_id=$1 AND player_id=$2',
            [season, nick, id]
          );
        const duringRead = (change: () => Promise<unknown>) =>
          vi
            .mocked(biwengerProviderClient.query)
            .mockImplementationOnce(async (endpoint) => {
              expect(endpoint).toBe(endpoints.LEAGUE_STANDINGS(providerLeague));
              return lookup.get(endpoint) as never;
            })
            .mockImplementationOnce(async (endpoint) => {
              expect(endpoint).toBe(endpoints.USER_PLAYERS(managerId));
              await change();
              return lookup.get(endpoint) as never;
            });

        // A separate session commits while the CLI is waiting for its roster.
        const scope = { seasonId: season, leagueId: providerLeague };
        const seller = createSellerOwnershipRepository(
          drizzle(local.pool, { schema }),
          async () => scope,
          async (id) => expect(id).toBe(season)
        );
        const captureSeller = () => seller.capturePlayerOwnership(nick, managerId, scope);
        const confirmDeparture = (
          snapshot: Awaited<ReturnType<typeof captureSeller>>,
          clear = seller.clearConfirmedPlayerOwner
        ) =>
          publishDeparture(
            {
              scope,
              snapshot,
              playerId: nick,
              ownerId: managerId,
              acknowledged: true,
              departed: true,
            },
            clear
          );
        const originalOwner = await captureSeller();
        const session = await local.pool.connect();
        try {
          await session.query('BEGIN READ ONLY');
          const readOnly = createSellerOwnershipRepository(
            drizzle(session, { schema }),
            async () => scope,
            async () => expect(scope.seasonId).toBe(season)
          );
          await expect(
            confirmDeparture(originalOwner, readOnly.clearConfirmedPlayerOwner)
          ).rejects.toThrow();
        } finally {
          await session.query('ROLLBACK');
          session.release();
        }
        expect((await owner()).owner_id).toBe(managerId);
        expect((await confirmDeparture(null)).status).toBe('insufficient');
        duringRead(async () =>
          expect((await confirmDeparture(originalOwner)).status).toBe('applied')
        );

        expect(await runSquads()).toBe(2);
        expect((await owner()).owner_id).toBeNull();

        const cleared = await owner();
        expect(await confirmDeparture(originalOwner)).toEqual({ status: 'conflict', affected: [] });
        expect(await owner()).toEqual(cleared);

        // A separate full retrieval can confirm reassignment to the original seller.
        vi.mocked(biwengerProviderClient.query).mockClear();
        expect(await runSquads()).toBe(0);
        expect(biwengerProviderClient.query).toHaveBeenCalledTimes(3);
        expect((await owner()).owner_id).toBe(managerId);
        duringRead(async () => {
          await changeOwner(null);
          await changeOwner(managerId);
        });
        expect(await runSquads()).toBe(2);

        // A seller holding a stale version cannot clear a later import.
        const originalLeague = lookup.get(endpoints.LEAGUE_STANDINGS(providerLeague))!;
        lookup.set(endpoints.LEAGUE_STANDINGS(providerLeague), {
          data: {
            id: providerLeague,
            users: [{ id: managerId }],
            standings: [{ id: managerId, name: 'Manager', teamSize: 1 }],
          },
        });
        const originalSquad = lookup.get(endpoints.USER_PLAYERS(managerId))!;
        lookup.set(endpoints.USER_PLAYERS(managerId), {
          data: { id: managerId, players: [{ id: powell }] },
        });
        duringRead(async () => {
          await changeOwner(null);
          await changeOwner(managerId);
        });
        expect(await runSquads()).toBe(2);
        expect((await owner()).owner_id).toBe(managerId);
        const beforeImport = await captureSeller();
        expect(await runSquads()).toBe(0);
        const afterImport = await owner();
        expect(afterImport.owner_id).toBeNull();
        expect((await confirmDeparture(beforeImport)).status).toBe('conflict');
        expect(await runSquads()).toBe(0);
        expect(await owner()).toEqual(afterImport);
        lookup.set(endpoints.USER_PLAYERS(managerId), originalSquad);
        lookup.set(endpoints.LEAGUE_STANDINGS(providerLeague), originalLeague);
        await changeOwner(managerId);
        const repair = () =>
          syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-tournaments']);
        const cup = (fixtures: unknown[]) =>
          lookup.set('/tournaments/41', {
            data: {
              id: 41,
              name: 'Cup',
              phases: { league: { name: 'League' } },
              rounds: [{ type: 'league', fixtures }],
            },
          });
        const fixture = (score: number, away: number | null) => ({
          id: 51,
          home: { id: managerId, score },
          away: { score: away },
        });
        const scores = async () =>
          (
            await local.pool.query(
              'SELECT t.status, f.home_score, f.away_score FROM tournaments t JOIN tournament_fixtures f ON t.season_id=f.season_id AND t.id=f.tournament_id WHERE t.season_id=$1 AND t.id=41',
              [season]
            )
          ).rows;
        cup([{ ...fixture(5, null), status: 'active' }]);
        await repair();
        expect(await scores()).toMatchObject([{ status: 'active' }]);
        cup([{ ...fixture(7, 0), status: 'finished' }]);
        await repair();
        expect(await scores()).toMatchObject([
          { status: 'finished', home_score: 7, away_score: 0 },
        ]);
        cup([fixture(5, null)]);
        await repair();
        await repair();
        expect(await scores()).toMatchObject([{ home_score: 7, away_score: 0 }]);
        for (const partial of [
          { id: 51, away: { score: 1 } },
          { id: 51, home: { id: managerId, score: 1 } },
        ]) {
          cup([partial]);
          await repair();
          expect(await scores()).toMatchObject([{ home_score: 7, away_score: 0 }]);
        }
        poolSpy.mockRestore();
      }
      const isolated = await runSync(
        { mode: 'bootstrap', season, step: 'initial-squads' },
        runtime
      );
      expect(isolated.steps[0].status).toBe('unchanged');
      const live = await runSync({ mode: 'live', season }, runtime);
      expect(live.status).toBe('completed');
      expect(live.steps.map(({ stepId }) => stepId)).toEqual(
        PIPELINE.filter((step) => step.modes.includes('live')).map((step) => step.id)
      );
      const replay = await runSync(
        { mode: 'routine', season, step: 'euroleague-games', forceGame: officialGameCode },
        runtime
      );
      expect(replay.steps[0].status).toBe('updated');
      expect(await getStats()).toEqual(expected);

      {
        const { syncData } = await import('../index');
        const cli = await import('../../db/cli');
        const createPool = cli.createCliPool;
        const poolSpy = vi
          .spyOn(cli, 'createCliPool')
          .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
        const repair = () =>
          syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-tournaments']);
        const cup = (fixtures: unknown[]) =>
          lookup.set('/tournaments/41', {
            data: {
              id: 41,
              name: 'Cup',
              phases: { league: { name: 'League' } },
              rounds: [{ type: 'league', fixtures }],
            },
          });
        const fixture = (score: number, away: number | null) => ({
          id: 51,
          home: { id: managerId, score },
          away: { score: away },
        });
        const snapshot = async () =>
          Promise.all(
            ['tournaments', 'tournament_fixtures', 'tournament_standings', 'tournament_phases'].map(
              async (table) =>
                (await local.pool.query('SELECT * FROM ' + table + ' WHERE season_id=$1', [season]))
                  .rows
            )
          );
        const saved = await snapshot();
        const duplicates = [fixture(1, 0), fixture(2, 0)];
        const results = [];
        for (const rows of [duplicates, duplicates, [...duplicates].reverse()]) {
          cup(rows);
          await repair();
          results.push(await snapshot());
        }
        expect(results).toEqual([saved, saved, saved]);
        poolSpy.mockRestore();
      }
      getSchedule.mockResolvedValue([
        { ...schedule, scheduledAt: new Date('2026-10-02T18:00:00Z'), isPlayed: false },
      ]);
      await runSync({ mode: 'routine', season, step: 'euroleague-master-data' }, runtime);
      expect(
        (
          await local.pool.query(
            'SELECT status, home_score, away_score FROM matches WHERE season_id = $1',
            [season]
          )
        ).rows
      ).toEqual([{ status: 'finished', home_score: 80, away_score: 72 }]);
      expect(await getStats()).toEqual(expected);

      await local.pool.query(`
        INSERT INTO players (id, name, euroleague_code) VALUES (910003, 'Late player', 'P002202');
        INSERT INTO player_seasons (season_id, player_id, team_id) VALUES ('2026-27', 910003, 9101);
      `);
      {
        const { syncData } = await import('../index');
        const cli = await import('../../db/cli');
        const createPool = cli.createCliPool;
        const poolSpy = vi
          .spyOn(cli, 'createCliPool')
          .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
        const repair = () =>
          syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-market']);
        const listings = async () =>
          (
            await local.pool.query(
              'SELECT * FROM market_listings WHERE season_id=$1 ORDER BY listed_at,player_id',
              [season]
            )
          ).rows;
        await local.pool.query(
          "INSERT INTO market_listings (season_id,player_id,listed_at,price) VALUES ($1,$2,'2025-01-02',99)",
          [season, nick]
        );
        const beforeMarket = await listings();
        expect(beforeMarket.length).toBeGreaterThan(0);
        lookup.set(endpoints.MARKET(providerLeague), {
          data: { sales: [{ player: powell, price: 10 }] },
        });
        expect(await repair()).toBe(2);
        expect(await listings()).toEqual(beforeMarket);
        const sales = [
          { player: nick, user: { id: managerId }, price: 1 },
          { player: nick, user: { id: managerId }, price: 2 },
        ];
        for (const rows of [sales, [...sales].reverse()]) {
          lookup.set(endpoints.MARKET(providerLeague), { data: { sales: rows } });
          await repair();
          expect(await listings()).toEqual(beforeMarket);
        }
        lookup.set(endpoints.MARKET(providerLeague), { data: { sales: [sales[0]] } });
        await repair();
        const changed = await listings();
        expect(changed).not.toEqual(beforeMarket);
        expect(changed).toContainEqual(expect.objectContaining({ price: 99 }));
        await repair();
        expect(await listings()).toEqual(changed);
        poolSpy.mockRestore();
      }
      getBoxScore.mockResolvedValueOnce([
        mapEuroleagueBoxScoreRow(
          { Player_ID: 'P002202', Player: 'Late player', Team: 'MAD', Points: 2147483648 },
          officialGameCode
        ),
      ]);
      const failedWrite = await runSync(
        { mode: 'routine', season, step: 'euroleague-games', forceGame: officialGameCode },
        runtime
      );
      expect(failedWrite.steps[0]).toMatchObject({
        status: 'failed',
        reason: 'apply',
        proposed: { games: 1, identityMappings: 1 },
        committed: {},
      });
      expect(
        (
          await local.pool.query(
            "SELECT player_id FROM official_player_mappings WHERE season_id = $1 AND provider_player_code = 'P002202'",
            [season]
          )
        ).rows
      ).toEqual([]);
      expect(await getStats()).toEqual(expected);

      const { syncData } = await import('../index');
      const cli = await import('../../db/cli');
      const createPool = cli.createCliPool;
      const poolSpy = vi
        .spyOn(cli, 'createCliPool')
        .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
      const repair = () =>
        syncData(['--mode=bootstrap', '--season=' + season, '--step=initial-squads']);

      const savedInitial = await local.pool.query(
        'SELECT player_id, price FROM initial_squads WHERE season_id = $1',
        [season]
      );
      await local.pool.query(
        'UPDATE market_values SET price = price + 1 WHERE season_id = $1 AND player_id = $2',
        [season, nick]
      );
      for (const table of ['finances', 'porras', 'matches', 'user_rounds']) {
        const { rows } = await local.pool.query(
          `SELECT round_id FROM ${table} WHERE season_id=$1`,
          [season]
        );
        expect(rows, table).toEqual([{ round_id: round.id }]);
      }
      expect(await repair()).toBe(2);
      poolSpy.mockRestore();
      const staleCoverage = await runSync(
        { mode: 'bootstrap', season, step: 'initial-squads' },
        runtime
      );
      expect(staleCoverage.steps[0]).toMatchObject({
        status: 'blocked',
        reason: expect.stringContaining('verify ownership'),
      });
      expect(
        (
          await local.pool.query(
            'SELECT player_id, price FROM initial_squads WHERE season_id = $1',
            [season]
          )
        ).rows
      ).toEqual(savedInitial.rows);

      {
        const { syncData } = await import('../index');
        const cli = await import('../../db/cli');
        const createPool = cli.createCliPool;
        const poolSpy = vi
          .spyOn(cli, 'createCliPool')
          .mockImplementation(() => createPool({ env: { DATABASE_URL: local.connectionString } }));
        const repair = () =>
          syncData(['--mode=bootstrap', '--season=' + season, '--step=biwenger-board']);
        const boardKey = endpoints.LEAGUE_BOARD(providerLeague, 0, 50);
        const lateBids = [{ user: { id: managerId, name: 'Manager' }, amount: 2500000 }];
        const boardWith = (bids: unknown[]) =>
          lookup.set(boardKey, {
            data: [
              {
                type: 'transfer',
                date: game.date,
                content: [{ player: powell, amount: 3000000, to: { name: 'Manager' }, bids }],
              },
            ],
          });
        const savedBids = async () =>
          (
            await local.pool.query(
              'SELECT bidder_id,amount FROM transfer_bids WHERE season_id=$1',
              [season]
            )
          ).rows;
        expect(await savedBids()).toEqual([]);
        for (const amounts of [
          [10, 20],
          [20, 10],
        ]) {
          const events = amounts.map((amount) => ({
            type: 'transfer',
            date: game.date,
            content: [
              {
                player: powell,
                amount: 3000000,
                to: { name: 'Manager' },
                bids: [{ user: { id: managerId }, amount }],
              },
            ],
          }));
          lookup.set(boardKey, { data: Array(50).fill(events[0]) });
          lookup.set(endpoints.LEAGUE_BOARD(providerLeague, 50, 50), { data: [events[1]] });
          const disputed = await runSync(
            { mode: 'bootstrap', season, step: 'biwenger-board' },
            runtime
          );
          expect(disputed.steps[0]).toMatchObject({
            status: 'conflict',
            counts: { lateBids: 0, conflicts: 1 },
          });
          expect(await savedBids()).toEqual([]);
        }
        boardWith([{ user: { id: [managerId] }, amount: 20 }]);
        await repair();
        expect(await savedBids()).toEqual([]);
        boardWith([...lateBids, { user: { id: 'unknown-user' }, amount: 1 }]);
        expect(await repair()).toBe(1);
        expect(await savedBids()).toEqual([]);
        boardWith(lateBids);
        const recovered = await runSync(
          { mode: 'bootstrap', season, step: 'biwenger-board' },
          runtime
        );
        expect(recovered.steps[0]).toMatchObject({
          committed: { lateBids: 1 },
          counts: { transfers: 0, lateBids: 1 },
        });
        expect(await repair()).toBe(0);
        const repeated = await runSync(
          { mode: 'bootstrap', season, step: 'biwenger-board' },
          runtime
        );
        expect(repeated.steps[0]).toMatchObject({
          committed: {},
          counts: { transfers: 0, lateBids: 0 },
        });
        expect(await savedBids()).toEqual([{ bidder_id: managerId, amount: 2500000 }]);
        boardWith([{ user: { id: managerId }, amount: 99 }]);
        const conflict = await runSync(
          { mode: 'bootstrap', season, step: 'biwenger-board' },
          runtime
        );
        expect(conflict.steps[0]).toMatchObject({ status: 'conflict', counts: { lateBids: 0 } });
        expect(await savedBids()).toEqual([{ bidder_id: managerId, amount: 2500000 }]);
        boardWith([]);
        await repair();
        expect(await savedBids()).toHaveLength(1);
        expect(
          (
            await local.pool.query('SELECT id FROM fichajes WHERE season_id=$1 AND player_id=$2', [
              season,
              powell,
            ])
          ).rows
        ).toHaveLength(1);
        poolSpy.mockRestore();
      }
    }, 30000);
  }
);
