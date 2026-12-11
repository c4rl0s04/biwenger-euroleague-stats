import type { Pool } from 'pg';
import { readFantasyPoints } from '../../sync/repositories/fantasy-points';
import { inTransaction } from '../transaction';
import type { DbClient } from './matches';

export type PlayerStatMutations = ReturnType<typeof preparePlayerStatMutations>;

export function preparePlayerStatMutations(db: DbClient, seasonId: string) {
  return {
    updateFantasyPoints: async (input: {
      playerId: number;
      roundId: number;
      fantasyPoints: number | null;
    }) => {
      await db.query(
        `INSERT INTO player_round_stats (season_id, player_id, round_id, fantasy_points)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT(season_id, player_id, round_id) DO UPDATE SET
           fantasy_points = COALESCE(EXCLUDED.fantasy_points, player_round_stats.fantasy_points)`,
        [seasonId, input.playerId, input.roundId, input.fantasyPoints]
      );
    },
  };
}

export function applyFantasyScores(
  db: Pool,
  seasonId: string,
  roundId: number,
  scores: { playerId: number; roundId: number; fantasyPoints: number; expected: number | null }[]
) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE player_round_stats IN SHARE ROW EXCLUSIVE MODE');
    const stored = await readFantasyPoints(
      client,
      seasonId,
      roundId,
      scores.map((score) => score.playerId)
    );
    if (scores.some((score) => (stored.get(score.playerId) ?? null) !== score.expected))
      return false;
    const mutations = preparePlayerStatMutations(client, seasonId);
    for (const score of scores) await mutations.updateFantasyPoints(score);
    return true;
  });
}
