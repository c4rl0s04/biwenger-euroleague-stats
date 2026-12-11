import type { Pool } from 'pg';
import type { UpsertLineupParams, UpsertUserRoundParams } from '../../db/mutations/users';

export interface StoredLineupSnapshot {
  rows: UpsertLineupParams[];
  result: UpsertUserRoundParams | null;
}

export async function readLineupSnapshots(
  db: Pick<Pool, 'query'>,
  season: string,
  round: number,
  userIds: string[]
) {
  const { rows } = await db.query<StoredLineupSnapshot & { id: string }>(
    `SELECT requested.manager_id AS id,
       COALESCE((SELECT json_agg(l ORDER BY l.player_id) FROM (
         SELECT user_id, round_id, round_name, player_id, is_captain, role FROM lineups
         WHERE season_id = $1 AND round_id = $2 AND user_id = requested.manager_id
       ) l), '[]') AS rows,
       (SELECT row_to_json(r) FROM (
         SELECT user_id, round_id, round_name, points, participated, alineacion FROM user_rounds
         WHERE season_id = $1 AND round_id = $2 AND user_id = requested.manager_id
       ) r) AS result
     FROM unnest($3::text[]) AS requested(manager_id)`,
    [season, round, userIds]
  );
  return new Map(rows.map(({ id, rows, result }) => [id, { rows, result }]));
}
