import type { Pool } from 'pg';
import type { UpsertUserParams } from '../../../db/mutations/users';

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

export function compareMembers(members: UpsertUserParams[], stored: StoredMember[]) {
  const byId = new Map(stored.map((row) => [row.id, row]));
  const active = new Set(members.map((row) => row.id));
  const updates = members.filter(({ id, name, icon }) => {
    const current = byId.get(id);
    return (
      !current ||
      current.name !== name ||
      current.global_name !== name ||
      current.status !== 'active' ||
      (icon !== null && current.icon !== icon)
    );
  });
  const deactivate = stored.some(({ id, status }) => !active.has(id) && status !== 'inactive');
  return { updates, deactivate, active: Array.from(active) };
}
