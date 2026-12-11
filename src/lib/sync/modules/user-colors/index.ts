import type { Pool } from 'pg';
import type { UserMutations } from '../../../db/mutations/users';
import type { SyncManager, SyncStepResult } from '../../manager';
import { applyColors, writeColors } from './apply';
import { compareColors } from './compare';
import { prepareColors } from './prepare';
import { readActiveMembers } from './retrieve';

export interface UserColorsDependencies {
  readMembers?: typeof readActiveMembers;
  prepareMutations?: (db: unknown, options: { seasonId: string }) => UserMutations;
}

export async function syncUserColors(
  manager: SyncManager,
  dependencies: UserColorsDependencies = {}
): Promise<SyncStepResult & { counts: { users: number; updated: number } }> {
  const { db, seasonId } = manager.context;
  if (!seasonId || !db || 'release' in db) {
    throw new Error('Canonical sync season was not resolved before user color assignment.');
  }

  const users = await manager.phase('retrieve', () =>
    (dependencies.readMembers ?? readActiveMembers)(db as Pool, seasonId)
  );
  const desired = await manager.phase('prepare', () => prepareColors(users));
  const proposal = await manager.phase('compare', () => compareColors(users, desired));
  const counts = { users: users.length, updated: 0 };
  if (!proposal.changes.length) {
    return {
      status: users.length ? 'unchanged' : 'no_work',
      summary: 'Season user colors verified.',
      counts,
    };
  }

  manager.countProposed('userColors', proposal.changes.length);
  const applied = await manager.phase('apply', async () => {
    if (!dependencies.prepareMutations) return applyColors(db as Pool, seasonId, proposal);
    await writeColors(dependencies.prepareMutations(db, { seasonId }), proposal);
    return true;
  });
  if (!applied) {
    return {
      status: 'conflict',
      summary: 'Season user colors retained.',
      reason: 'Season memberships changed',
      counts,
    };
  }
  manager.countCommitted('userColors', proposal.changes.length);
  return {
    status: 'updated',
    summary: 'Season user colors assigned.',
    counts: { ...counts, updated: proposal.changes.length },
  };
}

export const run = syncUserColors;
