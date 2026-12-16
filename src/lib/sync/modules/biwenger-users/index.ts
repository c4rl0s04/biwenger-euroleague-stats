import type { Pool } from 'pg';
import type { UserMutations } from '../../../db/mutations/users';
import { readMembers } from '../../repositories/members';
import type { SyncManager } from '../../manager';
import { applyMemberProposal, applyMembers } from './apply';
import { compareMembers } from './compare';
import { observeStandings } from './prepare';
import { fetchLeague } from './retrieve';

export interface UsersDependencies {
  fetchLeague?: () => Promise<unknown>;
  readState?: typeof readMembers;
  prepareMutations?: (
    db: unknown,
    options: { seasonId: string }
  ) => Pick<UserMutations, 'upsertUser' | 'markSeasonUsersInactiveExcept'>;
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
    delete manager.context.completeOwnershipSeason;
    delete manager.context.verifiedOwners;
    manager.context.membership = null;
    const { members, coverage, membership } = await observeStandings(manager, seasonId, getLeague);
    const counts = { users: members.length };
    if (!db || 'release' in db) throw new Error('User sync requires a pool.');
    const { state, proposal } = await manager.phase('compare', async () => {
      const state = await (dependencies.readState ?? readMembers)(db as Pool, seasonId);
      return { state, proposal: compareMembers(members, state) };
    });
    if (!membership || (proposal.deactivate && coverage !== 'complete')) {
      return {
        status: 'blocked' as const,
        summary: 'League memberships retained.',
        reason: !membership
          ? 'Unverified league participants or actor'
          : 'Unconfirmed active member departure',
        counts,
      };
    }
    if (!proposal.updates.length && !proposal.deactivate) {
      manager.context.membership = membership;
      return { status: 'unchanged' as const, summary: 'Biwenger league users unchanged.', counts };
    }
    manager.countProposed('members', proposal.updates.length);
    manager.countProposed('deactivations', proposal.deactivate ? 1 : 0);
    const applied = await manager.phase('apply', async () => {
      if (!dependencies.prepareMutations)
        return applyMemberProposal(db as Pool, seasonId, state, proposal);
      await applyMembers(dependencies.prepareMutations(db, { seasonId }), proposal);
      return true;
    });
    if (applied) {
      manager.context.membership = membership;
      manager.countCommitted('membershipSnapshots');
    }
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
