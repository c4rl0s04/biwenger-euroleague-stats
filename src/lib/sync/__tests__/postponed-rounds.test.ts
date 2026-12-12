import { describe, expect, it } from 'vitest';
import { canonicalRoundIds, resolveRoundId, groupRounds, sourcePriority } from '../rounds';
import { latestPredictions, comparePayments } from '../modules/biwenger-board/compare';
import { mergeRoundGames } from '../modules/match-linking/prepare';
import { reconcileScores } from '../modules/biwenger-fantasy-points/prepare';
import { prepareLineups } from '../modules/biwenger-lineups/prepare';
import { reconcileRoundSources } from '../modules/biwenger-lineups/compare';

describe('Postponed rounds', () => {
  it('groups English and Spanish calendar entries without activating a future replay', () => {
    const calendar = [
      { id: 4840, name: 'Round 30 (postponed)', status: 'pending' },
      { id: 4775, name: 'Jornada 30', status: 'finished' },
      { id: 4839, name: 'Jornada 30 (aplazada)', status: 'active' },
    ];
    const ids = canonicalRoundIds(calendar);
    const groups = groupRounds(calendar, (r) => resolveRoundId(r, ids));
    expect(groups).toHaveLength(1);
    expect(groups[0].dbId).toBe(4775);
    expect(groups[0].sources.map(sourcePriority)).toEqual([0, 1, -1]);
  });
  it('merges shared games once and rejects inconsistent teams', () => {
    const game = { id: 1, home: { id: 5 } };
    expect(mergeRoundGames([[game], [game, { id: 2 }]])).toEqual([game, { id: 2 }]);
    expect(() => mergeRoundGames([[game], [{ id: 1, home: { id: 6 } }]])).toThrow(
      'Inconsistent teams'
    );
  });
  it.each([false, true])(
    'keeps valid zeroes, skips missing points and rejects ties (reverse=%s)',
    (reverse) => {
      const batch = (priority: number, points: (number | null)[]) => ({
        priority,
        games: [
          { home: { reports: points.map((points, i) => ({ player: { id: i + 1 }, points })) } },
        ],
      });
      const inputs = [batch(0, [4, 6, 9]), batch(1, [0, null, 5]), batch(1, [0, null, 3])];
      const result = reconcileScores(reverse ? inputs.reverse() : inputs, 1);
      expect(result.scores.map((s) => s.fantasyPoints)).toEqual([0, 6]);
      expect(result.contradictory).toEqual([3]);
    }
  );
  it.each([false, true])(
    'selects complete manager snapshots independently (reverse=%s)',
    (reverse) => {
      const snapshot = (replay: boolean) =>
        prepareLineups(
          {
            data: {
              round: {
                standings: [1, 2, 3, 4].map((id) => ({
                  id,
                  name: 'M',
                  lineup: {
                    players: replay && id === 4 ? [] : replay && id === 2 ? [1] : [1, 2, 3, 4, 5],
                    count: !(replay && id === 4),
                    points: replay ? (id === 3 ? null : 0) : 20,
                  },
                })),
              },
            },
          },
          { id: 10, name: 'Jornada 1', finalized: true }
        );
      const result = reconcileRoundSources(
        [snapshot(reverse), snapshot(!reverse)],
        reverse ? [1, 0] : [0, 1],
        true
      );
      expect(result.snapshots.map((s) => s.result?.points)).toEqual([0, 20, 20, 20]);
    }
  );
  it('selects predictions by timestamp and retains ambiguous ties', () => {
    const row = { user_id: '1', round_id: 1, round_name: 'Jornada 1', result: '1-2', aciertos: 1 };
    const older = { date: 1, row };
    const newer = { date: 2, row: { ...row, result: '2-1' } };
    expect(latestPredictions([older, newer, older]).rows).toEqual([newer.row]);
    expect(latestPredictions([newer, { ...older, date: 2 }])).toEqual({ rows: [], ambiguous: 1 });
  });
  it('preserves separate bonus payments while skipping replayed events', () => {
    const first = {
      user_id: '1',
      round_id: 1,
      type: 'round_bonus',
      description: 'Bonus Jornada 1',
      date: '2026-01-05',
      amount: 100,
    };
    const next = { ...first, date: '2026-01-06' };
    expect(
      comparePayments([{ ...first, description: 'Bonus Round 1 (postponed)' }, next, next], [first])
    ).toEqual([next]);
  });
});
