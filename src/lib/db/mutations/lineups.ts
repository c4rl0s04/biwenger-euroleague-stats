import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import {
  ensureHistoricalMembership,
  prepareUserMutations,
  type UpsertLineupParams,
  type UpsertUserRoundParams,
} from './users';

/** Pin all replacement writes to one connection, preserving the last snapshot on failure. */
export async function replaceLineupSnapshot(
  pool: Pick<Pool, 'connect'>,
  seasonId: string,
  userId: string,
  roundId: number,
  rows: UpsertLineupParams[],
  result?: UpsertUserRoundParams,
  user?: { id: string; name: string }
) {
  await inTransaction(pool, async (client) => {
    if (user) await ensureHistoricalMembership(client, seasonId, user);
    const mutations = prepareUserMutations(client, { seasonId });
    if (result) await mutations.upsertUserRound(result);
    await mutations.deleteUserLineup({ user_id: userId, round_id: roundId });
    for (const row of rows) await mutations.upsertLineup(row);
  });
}
