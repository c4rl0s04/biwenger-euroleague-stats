import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import { prepareUserMutations, type UserMutations } from './users';
import { readMembers, type StoredMember } from '../../sync/repositories/members';
import type { compareMembers } from '../../sync/modules/biwenger-users/compare';

export async function applyMemberProposal(
  pool: Pool,
  seasonId: string,
  expected: StoredMember[],
  plan: ReturnType<typeof compareMembers>
) {
  return inTransaction(pool, async (client) => {
    await client.query('LOCK TABLE users, user_seasons IN SHARE ROW EXCLUSIVE MODE');
    if (JSON.stringify(await readMembers(client, seasonId)) !== JSON.stringify(expected)) {
      return false;
    }
    await applyMembers(prepareUserMutations(client, { seasonId }), plan);
    return true;
  });
}

export async function applyMembers(
  writer: Pick<UserMutations, 'upsertUser' | 'markSeasonUsersInactiveExcept'>,
  plan: ReturnType<typeof compareMembers>
) {
  for (const member of plan.updates) await writer.upsertUser(member);
  if (plan.deactivate) await writer.markSeasonUsersInactiveExcept(plan.active);
}
