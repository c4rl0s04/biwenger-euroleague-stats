import { prepareUserMutations, type UserMutations } from '../../../db/mutations/users';
import type { SyncManager } from '../../manager';

export interface UserColorsDependencies {
  prepareMutations?: (db: unknown, options: { seasonId: string }) => UserMutations;
}

/**
 * Ensures every season user has a deterministic color_index between 0 and 12 based on alphabetical ordering.
 */
export async function syncUserColors(
  manager: SyncManager,
  dependencies: UserColorsDependencies = {}
) {
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!seasonId) {
    throw new Error('Canonical sync season was not resolved before user color assignment.');
  }

  manager.log('Syncing user colors');
  const mutationsFactory = dependencies.prepareMutations || prepareUserMutations;

  try {
    const mutations = mutationsFactory(db as any, { seasonId });

    const users = await manager.phase('compare', async () => (await mutations.getAllUsers()).all());
    const changes = proposeColors(users);
    if (changes.length)
      await manager.phase('apply', async () => {
        for (const { id, color } of changes) await mutations.updateUserColor(color, id);
      });
    const updatedCount = changes.length;

    return {
      summary: 'Season-scoped user colors verified.',
      status: !users.length
        ? ('no_work' as const)
        : updatedCount
          ? ('updated' as const)
          : ('unchanged' as const),
      counts: { users: users.length, updated: updatedCount },
    };
  } catch (err: any) {
    throw new Error('Failed to assign season user colors.', { cause: err });
  }
}

/** Compatibility export */
export const run = syncUserColors;

export function proposeColors(users: { id: string; color_index: number | null }[]) {
  return users
    .map((user, index) => ({ id: user.id, color: index % 13, saved: user.color_index }))
    .filter(({ color, saved }) => color !== saved);
}
