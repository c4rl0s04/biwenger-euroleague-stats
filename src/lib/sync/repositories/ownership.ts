import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '../../db/transaction';

export interface OwnerAssignment {
  player_id: number;
  owner_id: string;
}

export async function readOwnershipBaseline(client: PoolClient, seasonId: string, lock = false) {
  const {
    rows: [season],
  } = await client.query<{
    source_league_id: string | null;
    status: string;
    is_sync_enabled: boolean | null;
    version: string;
  }>(
    `SELECT source_league_id, status, is_sync_enabled, xmin::text AS version
      FROM seasons WHERE id=$1 ${lock ? 'FOR SHARE' : ''}`,
    [seasonId]
  );
  const { rows: users } = await client.query<{ id: string; version: string }>(
    `SELECT user_id AS id, xmin::text AS version FROM user_seasons
     WHERE season_id=$1 AND COALESCE(status, 'active')='active' ORDER BY name, user_id`,
    [seasonId]
  );
  const { rows: players } = await client.query<{
    player_id: number;
    owner_id: string | null;
    version: string;
  }>(
    `SELECT player_id, owner_id, xmin::text AS version FROM player_seasons
     WHERE season_id=$1 ORDER BY player_id`,
    [seasonId]
  );
  return { season, users, players };
}

export function captureOwnership(db: Pool, seasonId: string) {
  return inTransaction(db, async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return readOwnershipBaseline(client, seasonId);
  });
}

export type OwnershipBaseline = Awaited<ReturnType<typeof captureOwnership>>;
