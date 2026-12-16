import { describe, expect, it, vi } from 'vitest';
import { classifyGames, closestOfficialGame } from '@/lib/competition/public';
import type { SyncManager } from '../../manager';
import { syncMatchRounds } from './service';

describe('fantasy game identity', () => {
  const game = { id: 8, home: { id: 1 }, away: { id: 2 }, date: 100 };
  const other = { id: 9, home: { id: 3 }, away: { id: 4 } };
  const scope = { seasonId: '2026-27', roundId: 1 };
  it.each([false, true])(
    'preserves usable evidence and withholds contradictory dates (reverse=%s)',
    (reverse) => {
      const observations = [
        { ...game, sourceId: 1 },
        { ...game, sourceId: 2, date: null },
        { ...other, sourceId: 1, date: 100 },
        { ...other, sourceId: 2, date: 200 },
      ];
      const result = classifyGames(scope, reverse ? observations.reverse() : observations);
      expect(result.games).toMatchObject([{ ...game, sourceIds: [1, 2] }]);
      expect(result.unresolved).toEqual([
        'Round 1: conflicting dates for fantasy game 9 (sources 1, 2).',
      ]);
    }
  );
  it('leaves ties and incomplete comparisons unresolved', () => {
    const first = { roundNumber: 1, scheduledAt: new Date(90000) };
    const last = { ...first, scheduledAt: new Date(110000) };
    expect(closestOfficialGame([first, last], 1, 100)).toBeNull();
    expect(closestOfficialGame([last, first], 1, null)).toBeNull();
    expect(closestOfficialGame([first, { ...last, scheduledAt: null }], 1, 90)).toBeNull();
  });
  it.each([false, true])(
    'blocks both claims before writing and keeps independent games (reverse=%s)',
    async (reverse) => {
      const upsertMatch = vi.fn();
      const warn = vi.fn();
      const manager = {
        context: {
          seasonId: scope.seasonId,
          db: {},
          officialSchedule: [
            { gameCode: 21, homeTeamCode: 'A', awayTeamCode: 'B' },
            { gameCode: 22, homeTeamCode: 'C', awayTeamCode: 'D' },
            { gameCode: 23, homeTeamCode: 'B', awayTeamCode: 'A' },
          ],
        },
        phase: (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        log: vi.fn(),
        warn,
      } as unknown as SyncManager;
      const rounds = [
        { id: 1, name: 'Round 1' },
        { id: 2, name: 'Round 2' },
      ];
      const results = await syncMatchRounds(manager, reverse ? rounds.reverse() : rounds, {
        fetchRoundGames: async (id) => (id === 1 ? [game, other] : [{ ...game, id: 10 }]),
        getOfficialTeamMappings: async () =>
          ['A', 'B', 'C', 'D'].map((providerTeamCode, i) => ({ teamId: i + 1, providerTeamCode })),
        readLinks: async () => [],
        prepareMutations: () => ({ upsertMatch }),
      });
      expect(results.map((r) => r.unresolved)).toEqual([1, 1]);
      expect(warn.mock.calls.flat().sort()).toEqual(
        [1, 2].map((id) => 'Round ' + id + ': competing claims for official game 21.')
      );
      expect(upsertMatch).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ official_game_code: 22 })
      );
    }
  );
});
