import type { OwnershipBaseline } from '../policy';
import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '@/lib/db/transaction';

export async function readOwnershipBaseline(
  client: PoolClient,
  seasonId: string,
  lock = false
): Promise<OwnershipBaseline> {
  const {
    rows: [season],
  } = await client.query<NonNullable<OwnershipBaseline['season']>>(
    `SELECT source_league_id, status, is_sync_enabled, xmin::text AS version
      FROM seasons WHERE id=$1 ${lock ? 'FOR SHARE' : ''}`,
    [seasonId]
  );
  const { rows: users } = await client.query<OwnershipBaseline['users'][number]>(
    `SELECT user_id AS id, xmin::text AS version FROM user_seasons
     WHERE season_id=$1 AND COALESCE(status, 'active')='active' ORDER BY name, user_id`,
    [seasonId]
  );
  const { rows: players } = await client.query<OwnershipBaseline['players'][number]>(
    `SELECT player_id, owner_id, xmin::text AS version FROM player_seasons
     WHERE season_id=$1 ORDER BY player_id`,
    [seasonId]
  );
  return { seasonId, season, users, players };
}

export function captureOwnership(db: Pool, seasonId: string) {
  return inTransaction(db, async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return readOwnershipBaseline(client, seasonId);
  });
}
