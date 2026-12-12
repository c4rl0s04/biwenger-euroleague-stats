import type { Pool } from 'pg';

export async function readFantasyPoints(
  db: Pick<Pool, 'query'>,
  season: string,
  round: number,
  ids: number[]
) {
  const { rows } = await db.query<{ player_id: number; fantasy_points: number | null }>(
    `SELECT player_id, fantasy_points FROM player_round_stats
     WHERE season_id = $1 AND round_id = $2 AND player_id = ANY($3::int[])`,
    [season, round, ids]
  );
  return new Map(rows.map(({ player_id, fantasy_points }) => [player_id, fantasy_points]));
}
