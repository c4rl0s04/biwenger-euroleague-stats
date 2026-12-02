import type { Pool } from 'pg';
import { inTransaction } from '../../../db/transaction';
import { z } from 'zod';
import { fetchLeague } from '../../../api/biwenger-client';
import { prepareUserMutations, type UserMutations } from '../../../db/mutations/users';
import type { SyncManager } from '../../manager';
import { compareMembers, readMembers } from './compare';

const member = z.object({
  id: z.union([z.int().positive(), z.string().regex(/^[1-9]\d*$/)]),
  name: z.string().refine((name) => name.trim().length > 0 && !name.includes('\0')),
  icon: z
    .string()
    .refine((icon) => !icon.includes('\0'))
    .nullish(),
});

const leagueStandings = z.object({ data: z.object({ standings: z.array(member).min(1) }) });

export interface UsersDependencies {
  fetchLeague?: () => Promise<unknown>;
  prepareMutations?: (db: unknown, options: { seasonId: string }) => UserMutations;
}

/**
 * Syncs league standings (users) to the local database.
 */
export async function syncBiwengerUsers(
  manager: SyncManager,
  dependencies: UsersDependencies = {}
) {
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!seasonId) {
    throw new Error('Canonical sync season was not resolved before user ingestion.');
  }

  manager.log('Fetching standings');
  const getLeague = dependencies.fetchLeague || fetchLeague;

  try {
    const payload = await manager.phase('retrieve', getLeague);
    const members = await manager.phase('prepare', () => prepareMembers(payload));
    const counts = { users: members.length };
    if (dependencies.prepareMutations) {
      const writer = dependencies.prepareMutations(db, { seasonId });
      await manager.phase('apply', () =>
        applyMembers(writer, {
          updates: members,
          active: members.map(({ id }) => id),
          deactivate: true,
        })
      );
      return { status: 'updated' as const, summary: 'Biwenger league users synchronized.', counts };
    }
    if (!db || 'release' in db) throw new Error('User sync requires a pool.');
    const { state, proposal } = await manager.phase('compare', async () => {
      const state = await readMembers(db as Pool, seasonId);
      return { state, proposal: compareMembers(members, state) };
    });
    if (!proposal.updates.length && !proposal.deactivate) {
      return { status: 'unchanged' as const, summary: 'Biwenger league users unchanged.', counts };
    }
    const applied = await manager.phase('apply', () =>
      inTransaction(db as Pool, async (client) => {
        await client.query('LOCK TABLE users, user_seasons IN SHARE ROW EXCLUSIVE MODE');
        if (JSON.stringify(await readMembers(client, seasonId)) !== JSON.stringify(state))
          return false;
        await applyMembers(prepareUserMutations(client, { seasonId }), proposal);
        return true;
      })
    );
    return {
      status: applied ? ('updated' as const) : ('conflict' as const),
      summary: applied ? 'Biwenger league users synchronized.' : 'League memberships retained.',
      reason: applied ? undefined : 'League memberships changed since comparison',
      counts: { users: members.length },
    };
  } catch (err) {
    throw new Error('Failed to synchronize Biwenger users.', { cause: err });
  }
}

/** Compatibility export */
export const run = syncBiwengerUsers;

export function prepareMembers(payload: unknown) {
  const league = leagueStandings.safeParse(payload);
  if (!league.success) throw new Error('Biwenger returned empty or invalid league standings.');
  const members = league.data.data.standings.map(({ id, name, icon }) => ({
    id: String(id),
    name,
    icon: icon?.trim() ? `https://cdn.biwenger.com/${icon}` : null,
  }));
  if (new Set(members.map(({ id }) => id)).size !== members.length) {
    throw new Error('Biwenger league standings contain duplicate member IDs.');
  }
  return members;
}

async function applyMembers(
  writer: Pick<UserMutations, 'upsertUser' | 'markSeasonUsersInactiveExcept'>,
  plan: ReturnType<typeof compareMembers>
) {
  for (const member of plan.updates) await writer.upsertUser(member);
  if (plan.deactivate) await writer.markSeasonUsersInactiveExcept(plan.active);
}
