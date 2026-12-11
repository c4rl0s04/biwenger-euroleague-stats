import type { Pool } from 'pg';
import { prepareUserMutations, type UserMutations } from './users';
import { inTransaction } from '../transaction';
import { readActiveMembers } from '../../sync/repositories/members';
import type { compareColors } from '../../sync/modules/user-colors/compare';

type ColorProposal = ReturnType<typeof compareColors>;

export async function writeColors(
  writer: Pick<UserMutations, 'updateUserColor'>,
  proposal: ColorProposal
) {
  for (const { id, color } of proposal.changes) await writer.updateUserColor(color, id);
}

export function applyColors(db: Pool, seasonId: string, proposal: ColorProposal) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE user_seasons IN SHARE ROW EXCLUSIVE MODE');
    const current = await readActiveMembers(client, seasonId);
    if (JSON.stringify(current) !== JSON.stringify(proposal.expected)) return false;
    await writeColors(prepareUserMutations(client, { seasonId }), proposal);
    return true;
  });
}
