import { isDeepStrictEqual } from 'node:util';
import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import { prepareUserMutations } from './users';
import { readOwnershipBaseline } from '../../sync/repositories/ownership';
import type { compareOwnership } from '../../sync/modules/biwenger-squads/compare';

export function applyOwnership(
  db: Pool,
  seasonId: string,
  proposal: ReturnType<typeof compareOwnership>
) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE user_seasons IN SHARE MODE');
    await client.query('LOCK TABLE player_seasons IN SHARE ROW EXCLUSIVE MODE');
    const current = await readOwnershipBaseline(client, seasonId, true);
    if (!isDeepStrictEqual(current, proposal.expected)) return false;
    if (proposal.changed) {
      await prepareUserMutations(client, { seasonId }).replaceSeasonOwnership(proposal.ownership);
    }
    return true;
  });
}
