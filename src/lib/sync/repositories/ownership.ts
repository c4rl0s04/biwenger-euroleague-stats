export interface OwnerAssignment {
  player_id: number;
  owner_id: string;
}

export async function readSeasonOwnership(
  db: { query: (sql: string, values: string[]) => Promise<{ rows: OwnerAssignment[] }> },
  seasonId: string
) {
  const { rows } = await db.query(
    `SELECT player_id, owner_id FROM player_seasons
     WHERE season_id = $1 AND owner_id IS NOT NULL ORDER BY player_id`,
    [seasonId]
  );
  return rows;
}

export function sameOwnership(left: OwnerAssignment[], right: OwnerAssignment[]) {
  return (
    left.length === right.length &&
    left.every(
      (row, i) => row.player_id === right[i].player_id && row.owner_id === right[i].owner_id
    )
  );
}
