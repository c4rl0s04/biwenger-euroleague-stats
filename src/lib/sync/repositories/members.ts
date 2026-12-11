import type { Pool } from 'pg';

export interface StoredMember {
  id: string;
  name: string;
  global_name: string;
  icon: string | null;
  status: string | null;
}

export async function readMembers(db: Pick<Pool, 'query'>, season: string) {
  const { rows } = await db.query<StoredMember>(
    `SELECT us.user_id AS id, us.name, users.name AS global_name, us.icon, us.status
     FROM user_seasons us JOIN users ON users.id = us.user_id
     WHERE us.season_id = $1 ORDER BY us.user_id`,
    [season]
  );
  return rows;
}

export interface ActiveMember {
  id: string;
  name: string;
  color_index: number | null;
}

export async function readActiveMembers(db: Pick<Pool, 'query'>, seasonId: string) {
  const { rows } = await db.query<ActiveMember>(
    `SELECT user_id AS id, name, color_index FROM user_seasons
     WHERE season_id = $1 AND COALESCE(status, 'active') = 'active'
     ORDER BY name, user_id`,
    [seasonId]
  );
  return rows;
}
