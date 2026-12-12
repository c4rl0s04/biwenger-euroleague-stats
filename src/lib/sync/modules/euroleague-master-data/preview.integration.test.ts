import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  startDisposablePostgres,
  type DisposablePostgres,
} from '../../../../../scripts/db/disposable-postgres';
import { runMigrations } from '../../../../../scripts/db/migrate';
import { mapEuroleagueBoxScoreRow } from '../../../api/euroleague/box-score.mapper';
import { createEuroleagueClient } from '../../../api/euroleague/runtime';
import type { EuroleagueScheduleGame } from '../../../api/euroleague/types';
import { prepareOfficialGameMutations } from '../../../db/mutations/official/game-data';
import { prepareOfficialCalendarMutations } from '../../../db/mutations/official/calendar';
import { runSync } from '../../run-sync';
import { SyncManager } from '../../manager';

describe.runIf(process.env.RUN_SYNC_MODULE_DB_TESTS === 'true')(
  'official identity and replay in PostgreSQL',
  () => {
    let local: DisposablePostgres;
    const season = '2026-27';
    const date = new Date('2026-10-01T18:00:00.000Z');
    const schedule: EuroleagueScheduleGame = {
      gameCode: 901,
      gameId: 'E2026_901',
      seasonYear: 2026,
      roundNumber: 1,
      roundCode: 'RS',
      phase: null,
      homeTeamCode: 'MAD',
      awayTeamCode: 'BAR',
      homeTeamName: 'Real Madrid',
      awayTeamName: 'Barcelona',
      scheduledAt: date,
      arenaCode: 'MAD1',
      arenaName: 'Calendar venue',
      arenaCapacity: 1000,
      isDateConfirmed: true,
      isTimeConfirmed: true,
      isPlayed: false,
      raw: {},
    };
    const websiteImage = 'https://example.test/portrait.png';

    beforeAll(async () => {
      local = await startDisposablePostgres();
      await runMigrations(local.pool);
      vi.stubEnv('SEASON_ID', season);
      vi.stubEnv('EUROLEAGUE_SEASON_CODE', 'E2026');
      vi.stubEnv('BIWENGER_LEAGUE_ID', '910');
      await local.pool.query(`
      UPDATE seasons SET status = 'frozen', is_sync_enabled = false WHERE id = '2025-26';
      INSERT INTO seasons (id, name, status, starts_at, is_sync_enabled, source_league_id, euroleague_code)
      VALUES ('2026-27', 'Fixture', 'active', '2026-09-01', true, '910', 'E2026')
      ON CONFLICT (id) DO UPDATE SET status = 'active', is_sync_enabled = true,
        source_league_id = '910', euroleague_code = 'E2026';
      INSERT INTO teams (id, name, code) VALUES (9101, 'Real Madrid', 'MAD'), (9102, 'Barcelona', 'BAR');
      INSERT INTO team_seasons (season_id, team_id, name) VALUES
        ('2026-27', 9101, 'Real Madrid'), ('2026-27', 9102, 'Barcelona');
      INSERT INTO players (id, name) VALUES (42134, 'SMITH JR.'), (910001, 'Dwight Powell');
      INSERT INTO player_seasons (season_id, player_id, team_id)
      VALUES ('2026-27', 42134, 9101), ('2026-27', 910001, 9102);
      INSERT INTO official_player_mappings
        (season_id, provider, provider_player_code, provider_name, provider_team_code, image_url, raw_payload, status, match_method, confidence)
      VALUES ('2026-27', 'euroleague_advanced', 'P015244', 'SMITH JR, NICK', 'MAD',
        '${websiteImage}', '{"website_image":{"source":"euroleague_website"}}'::jsonb, 'review_required', 'unmatched', 0);
      INSERT INTO matches (season_id, round_id, round_name, home_id, away_id, official_game_code, status, home_score, away_score)
      VALUES ('2026-27', 1, 'Jornada 1', 9101, 9102, 901, 'finished', 70, 60);
      INSERT INTO player_round_stats (season_id, round_id, player_id, fantasy_points)
      VALUES ('2026-27', 1, 42134, 27);
    `);
    }, 120000);

    afterAll(async () => {
      vi.unstubAllEnvs();
      await local?.cleanup();
    });

    it('rejects a write in the dedicated preview transaction', async () => {
      const manager = new SyncManager({
        runtime: { db: local.pool, euroleague: createEuroleagueClient() },
        seasonId: season,
        previewPlayerMappings: true,
      });
      manager.addStep({
        id: 'readonly-probe',
        title: 'Read-only transaction test',
        source: 'database',
        writes: [],
        modes: ['routine'],
        dependencies: [],
        async run(sync) {
          const db = sync.context.db;
          if (!db || !('release' in db)) throw new Error('Expected a dedicated connection.');
          await expect(
            db.query('UPDATE seasons SET name = name WHERE id = $1', [season])
          ).rejects.toMatchObject({ code: '25006' });
        },
      });
      expect((await manager.run()).status).toBe('completed');
    });

    it('uses a read-only snapshot and then applies the same links, preserving the web portrait', async () => {
      const euroleague = createEuroleagueClient();
      vi.spyOn(euroleague, 'getSchedule').mockResolvedValue([schedule]);
      vi.spyOn(euroleague, 'getStandings').mockResolvedValue([
        {
          roundNumber: 1,
          teamCode: 'MAD',
          teamName: 'Real Madrid',
          crestUrl: null,
          position: 1,
          gamesPlayed: 0,
          gamesWon: 0,
          gamesLost: 0,
          pointsFor: 0,
          pointsAgainst: 0,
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
          imageUrl: 'https://example.test/api.png',
          teamImageUrl: null,
          age: 35,
          raw: {},
        },
      ]);
      const runtime = { db: local.pool, euroleague };
      const request = { mode: 'routine', step: 'euroleague-master-data', season } as const;
      const fetchLinks = async () =>
        (
          await local.pool.query(
            'SELECT provider_player_code, player_id, image_url, match_method FROM official_player_mappings WHERE season_id = $1 ORDER BY provider_player_code',
            [season]
          )
        ).rows;
      const before = await fetchLinks();
      const preview = await runSync({ ...request, previewPlayerMappings: true }, runtime);
      expect(preview.status).toBe('completed');
      expect(preview.steps[0].phases.map(({ phase }) => phase)).toEqual([
        'retrieve',
        'prepare',
        'compare',
      ]);
      expect(await fetchLinks()).toEqual(before);

      const result = await runSync(request, runtime);
      expect(result.steps[0].counts).toEqual(preview.steps[0].counts);
      expect(await fetchLinks()).toEqual([
        {
          provider_player_code: 'P000901',
          player_id: 910001,
          image_url: 'https://example.test/api.png',
          match_method: 'exact_name_team',
        },
        {
          provider_player_code: 'P015244',
          player_id: 42134,
          image_url: websiteImage,
          match_method: 'exact_surname_team',
        },
      ]);
      expect(await fetchLinks()).toHaveLength(2);
    });

    it('replays a linked player boxscore through the force-game entry point', async () => {
      await local.pool.query(
        "UPDATE official_player_mappings SET status = 'matched', player_id = 42134 WHERE season_id = $1 AND provider_player_code = 'P015244'",
        [season]
      );
      const euroleague = createEuroleagueClient();
      vi.spyOn(euroleague, 'getGameReport').mockResolvedValue({
        gameCode: 901,
        roundNumber: 1,
        phase: 'RS',
        homeTeamCode: 'MAD',
        awayTeamCode: 'BAR',
        homeScore: 80,
        awayScore: 72,
        scheduledAt: new Date('2026-10-02T18:00:00Z'),
        isPlayed: true,
        homeCrestUrl: null,
        awayCrestUrl: null,
        raw: {},
      });
      vi.spyOn(euroleague, 'getGameMetadata').mockResolvedValue(null);
      vi.spyOn(euroleague, 'getPlayByPlay').mockResolvedValue([]);
      vi.spyOn(euroleague, 'getShots').mockResolvedValue([]);
      vi.spyOn(euroleague, 'getPlayerBoxScore').mockResolvedValue([
        mapEuroleagueBoxScoreRow(
          {
            Player_ID: 'P015244',
            Player: 'SMITH JR, NICK',
            Team: 'MAD',
            Minutes: '12:00',
            Points: 8,
          },
          901
        ),
      ]);

      const result = await runSync(
        { mode: 'routine', step: 'euroleague-games', forceGame: 901, season },
        { db: local.pool, euroleague }
      );
      expect(result.steps[0]).toMatchObject({
        status: 'updated',
        counts: { candidates: 1, updated: 1 },
      });
      const data = await local.pool.query(
        'SELECT points, fantasy_points FROM player_round_stats WHERE season_id = $1 AND player_id = 42134 AND round_id = 1',
        [season]
      );
      expect(data.rows).toEqual([{ points: 8, fantasy_points: 27 }]);
    });

    it('guards a stale replay and preserves schedule authority, fantasy points and finalized scores', async () => {
      const writer = prepareOfficialGameMutations(local.pool, season);
      await local.pool.query(
        'UPDATE matches SET home_score = 70, away_score = 60, payload_checksum = NULL WHERE season_id = $1 AND official_game_code = 901',
        [season]
      );
      await prepareOfficialCalendarMutations(local.pool, season).upsertScheduleGame(schedule);
      const input = {
        gameCode: 901,
        roundId: 1,
        report: null,
        metadata: null,
        boxscore: [],
        playByPlay: null,
        shots: null,
        checksum: null,
        finalized: false,
      };
      expect(await writer.persistGameData({ ...input, expectedChecksum: 'old' })).toBe('conflict');
      await writer.persistGameData({ ...input, expectedChecksum: null });
      const data = await local.pool.query(`
      SELECT matches.status, matches.home_score, matches.away_score, matches.arena_name,
             player_round_stats.fantasy_points
      FROM matches JOIN player_round_stats USING (season_id, round_id)
      WHERE matches.season_id = '2026-27' AND matches.official_game_code = 901
    `);
      expect(data.rows).toEqual([
        {
          status: 'finished',
          home_score: 70,
          away_score: 60,
          arena_name: 'Calendar venue',
          fantasy_points: 27,
        },
      ]);
    });
  }
);
