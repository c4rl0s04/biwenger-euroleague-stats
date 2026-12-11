import type { Pool } from 'pg';

export interface StoredMatchLink {
  round_id: number;
  round_name: string;
  home_id: number;
  away_id: number;
  official_game_code: number | null;
  date: Date | null;
  status: string;
  arena_code: string | null;
  arena_name: string | null;
  arena_capacity: number | null;
}

export async function readMatchLinks(
  db: Pick<Pool, 'query'>,
  seasonId: string,
  roundId: number,
  gameCodes: number[]
) {
  const { rows } = await db.query<StoredMatchLink>(
    `SELECT round_id, round_name, home_id, away_id, official_game_code, date, status,
            arena_code, arena_name, arena_capacity
     FROM matches WHERE season_id = $1 AND (round_id = $2 OR official_game_code = ANY($3::int[]))
     ORDER BY id`,
    [seasonId, roundId, gameCodes]
  );
  return rows;
}
