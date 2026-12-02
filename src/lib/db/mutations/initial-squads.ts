import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import { prepareUserMutations, type InsertInitialSquadParams } from './users';

export async function readInitialSquads(
  db: { query: (sql: string, values: string[]) => Promise<{ rows: InsertInitialSquadParams[] }> },
  seasonId: string
): Promise<InsertInitialSquadParams[]> {
  const { rows } = await db.query(
    'SELECT user_id, player_id, price FROM initial_squads WHERE season_id = $1',
    [seasonId]
  );
  return rows;
}

export function sameInitialSquads(
  left: readonly InsertInitialSquadParams[],
  right: readonly InsertInitialSquadParams[]
): boolean {
  const prices = new Map(left.map((row) => [`${row.user_id}:${row.player_id}`, row.price]));
  return (
    left.length === right.length &&
    right.every((row) => prices.get(`${row.user_id}:${row.player_id}`) === row.price)
  );
}

export async function replaceInitialSquads(
  pool: Pick<Pool, 'connect'>,
  seasonId: string,
  rows: readonly InsertInitialSquadParams[],
  expected: readonly InsertInitialSquadParams[]
): Promise<boolean> {
  return inTransaction(pool, async (client) => {
    await client.query('LOCK TABLE initial_squads IN SHARE ROW EXCLUSIVE MODE');
    if (!sameInitialSquads(await readInitialSquads(client, seasonId), expected)) return false;
    const mutations = prepareUserMutations(client, { seasonId });
    await mutations.clearInitialSquads();
    for (const row of rows) await mutations.insertInitialSquad(row);
    return true;
  });
}
