import { parseBiwengerRoundGames } from '@/features/provider/server';
import { describe, expect, it, vi } from 'vitest';
import { closestOfficialGame, roundNumber, syncBiwengerMatches } from './service';

describe('Biwenger Matches Service', () => {
  describe('roundNumber helper', () => {
    it('extracts number from Jornada and Round formats', () => {
      expect(roundNumber('Jornada 5')).toBe(5);
      expect(roundNumber('Round 12')).toBe(12);
      expect(roundNumber('Jornada 34 (aplazada)')).toBe(34);
    });

    it('returns null for non-numbered rounds', () => {
      expect(roundNumber('Final Four')).toBeNull();
      expect(roundNumber('Eliminatoria')).toBeNull();
    });
  });

  describe('closestOfficialGame', () => {
    it('returns null when candidates list is empty', () => {
      expect(closestOfficialGame([], 1, null)).toBeNull();
    });

    it('prioritizes candidate with matching round number', () => {
      const candidateRound1 = {
        gameCode: 10,
        roundNumber: 1,
        scheduledAt: new Date('2025-10-01T18:00:00Z'),
      };

      const candidateRound2 = {
        ...candidateRound1,
        gameCode: 20,
        roundNumber: 2,
      };

      const result = closestOfficialGame([candidateRound2, candidateRound1], 1, null);
      expect(result?.gameCode).toBe(10);
    });

    it('ranks by scheduled timestamp closeness if round numbers match or are null', () => {
      const candidateA = {
        gameCode: 1,
        roundNumber: 5,
        scheduledAt: new Date('2025-10-05T18:00:00Z'),
      };

      const candidateB = {
        ...candidateA,
        gameCode: 2,
        scheduledAt: new Date('2025-10-10T18:00:00Z'),
      };

      // Biwenger date in unix epoch seconds close to candidate B: 2025-10-10T17:50:00Z
      const biwengerDateSec = new Date('2025-10-10T17:50:00Z').getTime() / 1000;
      const result = closestOfficialGame([candidateA, candidateB], 5, biwengerDateSec);
      expect(result?.gameCode).toBe(2);
    });
  });

  describe('syncBiwengerMatches orchestration', () => {
    it('throws when seasonId is missing', async () => {
      const manager: any = {
        context: { db: {} },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        warn: vi.fn(),
        log: vi.fn(),
      };

      await expect(syncBiwengerMatches(manager, { id: 1, name: 'Jornada 1' })).rejects.toThrow(
        'The writable season was not resolved.'
      );
    });

    it('matches Biwenger games to official games and persists match records', async () => {
      const mockUpsertMatch = vi.fn().mockResolvedValue(undefined);
      const mockMutations: any = {
        upsertMatch: mockUpsertMatch,
      };

      const manager: any = {
        context: { db: {}, seasonId: '2025-26', season: { euroleagueCode: 'E2025' } },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        warn: vi.fn(),
        log: vi.fn(),
        resolveRoundId: vi.fn((r) => r.id),
      };

      const mockFetchRoundGames = vi.fn().mockResolvedValue(
        parseBiwengerRoundGames({
          data: {
            games: [
              {
                id: 1001,
                home: { id: 1 },
                away: { id: 2 },
                date: 1759685765,
              },
            ],
          },
        })
      );

      const mockGetOfficialTeamMappings = vi.fn().mockResolvedValue([
        { teamId: 1, providerTeamCode: 'MAD' },
        { teamId: 2, providerTeamCode: 'BAR' },
      ]);

      const mockGetSchedule = vi.fn().mockResolvedValue([
        {
          gameCode: 55,
          roundNumber: 1,
          scheduledAt: new Date(1759685765000),
          isPlayed: true,
          homeTeamCode: 'MAD',
          awayTeamCode: 'BAR',
        },
      ]);

      const result = await syncBiwengerMatches(
        manager,
        { id: 1, name: 'Jornada 1' },

        {
          fetchRoundGames: mockFetchRoundGames,
          getOfficialTeamMappings: mockGetOfficialTeamMappings,
          getSchedule: mockGetSchedule,
          prepareMutations: () => mockMutations,
          readLinks: async () => [],
        }
      );

      expect(mockUpsertMatch).toHaveBeenCalledTimes(1);
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        expect.objectContaining({
          round_id: 1,
          round_name: 'Jornada 1',
          home_id: 1,
          away_id: 2,
          official_game_code: 55,
          status: 'finished',
        })
      );
      expect(result.synced).toBe(1);
      expect(result.games).toBe(1);
    });

    it('reports a pending link when the official game is missing', async () => {
      const mockMutations: any = {
        upsertMatch: vi.fn(),
      };

      const manager: any = {
        context: { db: {}, seasonId: '2025-26', season: { euroleagueCode: 'E2025' } },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        warn: vi.fn(),
        log: vi.fn(),
        resolveRoundId: vi.fn((r) => r.id),
      };

      const mockFetchRoundGames = vi.fn().mockResolvedValue(
        parseBiwengerRoundGames({
          data: {
            games: [
              {
                id: 1001,
                home: { id: 1 },
                away: { id: 2 },
              },
            ],
          },
        })
      );

      // Mappings exist, but official schedule has NO games between MAD and BAR
      const mockGetOfficialTeamMappings = vi.fn().mockResolvedValue([
        { teamId: 1, providerTeamCode: 'MAD' },
        { teamId: 2, providerTeamCode: 'BAR' },
      ]);

      const mockGetSchedule = vi.fn().mockResolvedValue([]);

      await expect(
        syncBiwengerMatches(
          manager,
          { id: 1, name: 'Jornada 1' },

          {
            fetchRoundGames: mockFetchRoundGames,
            getOfficialTeamMappings: mockGetOfficialTeamMappings,
            getSchedule: mockGetSchedule,
            prepareMutations: () => mockMutations,
            readLinks: async () => [],
          }
        )
      ).resolves.toMatchObject({ synced: 0, unresolved: 1 });
    });

    it('rejects when a team appears in multiple matches within the same round', async () => {
      const mockMutations: any = {
        upsertMatch: vi.fn(),
      };

      const manager: any = {
        context: { db: {}, seasonId: '2025-26', season: { euroleagueCode: 'E2025' } },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        warn: vi.fn(),
        log: vi.fn(),
        resolveRoundId: vi.fn((r) => r.id),
      };

      // Team 1 appears in both Match 1 (home) and Match 2 (away) in Round 1
      const mockFetchRoundGames = vi.fn().mockResolvedValue(
        parseBiwengerRoundGames({
          data: {
            games: [
              { id: 1001, home: { id: 1 }, away: { id: 2 } },
              { id: 1002, home: { id: 3 }, away: { id: 1 } },
            ],
          },
        })
      );

      const mockGetOfficialTeamMappings = vi.fn().mockResolvedValue([
        { teamId: 1, providerTeamCode: 'MAD' },
        { teamId: 2, providerTeamCode: 'BAR' },
        { teamId: 3, providerTeamCode: 'OLY' },
      ]);

      await expect(
        syncBiwengerMatches(
          manager,
          { id: 1, name: 'Jornada 1' },

          {
            fetchRoundGames: mockFetchRoundGames,
            getOfficialTeamMappings: mockGetOfficialTeamMappings,
            getSchedule: vi.fn().mockResolvedValue([]),
            prepareMutations: () => mockMutations,
            readLinks: async () => [],
          }
        )
      ).rejects.toThrow(
        /Invariant violation: Team 1 appears in multiple matches for round Jornada 1/
      );
    });
  });
});
