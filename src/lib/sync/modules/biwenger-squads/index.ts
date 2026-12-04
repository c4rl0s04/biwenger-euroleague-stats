import type { Pool } from 'pg';
import { inTransaction } from '../../../db/transaction';
import { readSeasonOwnership, sameOwnership } from '../../repositories/ownership';
import { z } from 'zod';
import { biwengerFetch } from '../../../api/biwenger-client';
import { CONFIG } from '../../../config';
import { prepareUserMutations } from '../../../db/mutations/users';
import type { SyncManager } from '../../manager';

const squadResponse = z.object({
  data: z.object({ players: z.array(z.object({ id: z.int32().positive() })) }),
});

export interface BiwengerSquadsDependencies {
  fetch: (endpoint: string) => Promise<unknown>;
}

export const defaultSquadsDependencies: BiwengerSquadsDependencies = {
  fetch: biwengerFetch,
};

export interface BiwengerSquadsSyncResult {
  summary: string;
  status: 'blocked' | 'updated' | 'unchanged' | 'conflict';
  reason?: string;
  counts: {
    users: number;
    playersOwned: number;
  };
}

export async function syncBiwengerSquads(
  manager: SyncManager,
  dependencies: BiwengerSquadsDependencies = defaultSquadsDependencies
): Promise<BiwengerSquadsSyncResult> {
  const { db, seasonId } = manager.context;
  if (!db || 'release' in db || !seasonId)
    throw new Error('Squad sync requires a database and a resolved season.');
  manager.log('Syncing squads and ownership');

  const mutations = prepareUserMutations(db, { seasonId });
  const users = await manager.phase(
    'compare',
    async () => (await mutations.getAllUsers()).all() as { id: string }[]
  );

  if (users.length === 0) {
    manager.log('No users found in database; skipping squad sync');
    return {
      status: 'blocked',
      reason: 'Missing active season memberships',
      summary: 'No users found; ownership was not changed.',
      counts: { users: 0, playersOwned: 0 },
    };
  }

  const received = await manager.phase('retrieve', async () => {
    const squads: { userId: string; payload: unknown }[] = [];
    for (const { id } of users) {
      try {
        squads.push({
          userId: id,
          payload: await dependencies.fetch(CONFIG.ENDPOINTS.BIWENGER.USER_PLAYERS(id)),
        });
      } catch (cause) {
        throw new Error(`Failed to synchronize squad for user ${id}.`, { cause });
      }
    }
    return squads;
  });
  const ownership = await manager.phase('prepare', () => prepareOwnership(received));
  const current = await manager.phase('compare', () => readSeasonOwnership(db, seasonId));
  const counts = { users: users.length, playersOwned: ownership.length };
  if (sameOwnership(current, ownership)) {
    return { status: 'unchanged', summary: 'Current Biwenger ownership verified.', counts };
  }
  const applied = await manager.phase('apply', () =>
    inTransaction(db as Pool, async (client) => {
      await client.query('LOCK TABLE user_seasons IN SHARE MODE');
      await client.query('LOCK TABLE player_seasons IN SHARE ROW EXCLUSIVE MODE');
      const writer = prepareUserMutations(client, { seasonId });
      const memberships = (await writer.getAllUsers()).all();
      const expectedUsers = new Set(users.map(({ id }) => id));
      if (
        memberships.length !== expectedUsers.size ||
        memberships.some(({ id }) => !expectedUsers.has(id))
      )
        return false;
      if (!sameOwnership(current, await readSeasonOwnership(client, seasonId))) return false;
      await writer.replaceSeasonOwnership(ownership);
      return true;
    })
  );
  return applied
    ? { status: 'updated', summary: 'Current Biwenger ownership synchronized.', counts }
    : {
        status: 'conflict',
        summary: 'Biwenger ownership retained.',
        reason: 'Season memberships or ownership changed during comparison',
        counts,
      };
}

export function prepareOwnership(received: { userId: string; payload: unknown }[]) {
  const ownership = new Map<number, string>();
  for (const { userId, payload } of received) {
    const squad = squadResponse.safeParse(payload);
    if (!squad.success) throw new Error(`Failed to synchronize squad for user ${userId}.`);
    for (const { id } of squad.data.data.players) {
      const owner = ownership.get(id);
      if (owner !== undefined && owner !== userId) {
        throw new Error(`Failed to synchronize squad for user ${userId}.`, {
          cause: new Error('Biwenger returned the same player in multiple squads.'),
        });
      }
      ownership.set(id, userId);
    }
  }
  return Array.from(ownership, ([player_id, owner_id]) => ({ player_id, owner_id })).sort(
    (a, b) => a.player_id - b.player_id
  );
}

export const run = syncBiwengerSquads;
