import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import { prepareUserMutations } from './users';
import { readSeasonOwnership, sameOwnership } from '../../sync/repositories/ownership';
import type { compareOwnership } from '../../sync/modules/biwenger-squads/compare';

export function applyOwnership(
  db: Pool,
  seasonId: string,
  proposal: ReturnType<typeof compareOwnership>
) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE user_seasons IN SHARE MODE');
    await client.query('LOCK TABLE player_seasons IN SHARE ROW EXCLUSIVE MODE');
    const writer = prepareUserMutations(client, { seasonId });
    const memberships = (await writer.getAllUsers()).all();
    const expectedUsers = proposal.activeUserIds;
    if (
      memberships.length !== expectedUsers.size ||
      memberships.some(({ id }) => !expectedUsers.has(id))
    )
      return false;
    if (!sameOwnership(proposal.expected, await readSeasonOwnership(client, seasonId)))
      return false;
    await writer.replaceSeasonOwnership(proposal.ownership);
    return true;
  });
}
