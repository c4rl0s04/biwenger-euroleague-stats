import { isDeepStrictEqual } from 'node:util';
import {
  readLineupSnapshots,
  type StoredLineupSnapshot,
} from '../../sync/repositories/lineup-snapshots';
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
  user?: { id: string; name: string },
  expected?: StoredLineupSnapshot
) {
  return inTransaction(pool, async (client) => {
    if (expected) {
      await client.query('LOCK TABLE lineups, user_rounds IN SHARE ROW EXCLUSIVE MODE');
      const current = (await readLineupSnapshots(client, seasonId, roundId, [userId])).get(userId);
      if (!isDeepStrictEqual(current, expected)) return false;
    }
    if (user) await ensureHistoricalMembership(client, seasonId, user);
    const mutations = prepareUserMutations(client, { seasonId });
    if (result) await mutations.upsertUserRound(result);
    await mutations.deleteUserLineup({ user_id: userId, round_id: roundId });
    for (const row of rows) await mutations.upsertLineup(row);
    return true;
  });
}
