import { observeStandings, matchesMembership, unchangedMembership } from '../../standings';
import { fetchLeague } from '../../../api/biwenger-client';
import {
  captureOwnership,
  eligibleSeason,
  compareOwnership,
  publishRoster,
} from '@/features/ownership/server';

import type { SyncManager } from '../../manager';
import { prepareOwnership } from './prepare';
import {
  defaultSquadsDependencies,
  retrieveSquads,
  type BiwengerSquadsDependencies,
} from './retrieve';
export { defaultSquadsDependencies, type BiwengerSquadsDependencies } from './retrieve';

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
  if (!db || !('totalCount' in db) || !seasonId)
    throw new Error('Squad sync requires a database and a resolved season.');
  manager.log('Syncing squads and ownership');

  delete manager.context.completeOwnershipSeason;
  delete manager.context.verifiedOwners;
  const baseline = await manager.phase('compare', () => captureOwnership(db, seasonId));
  const { users } = baseline;
  if (!eligibleSeason(baseline, manager.context.season?.sourceLeagueId)) {
    return {
      status: 'conflict',
      summary: 'Biwenger ownership retained.',
      reason: 'Season eligibility or league changed',
      counts: { users: users.length, playersOwned: 0 },
    };
  }

  if (users.length === 0) {
    manager.log('No users found in database; skipping squad sync');
    return {
      status: 'blocked',
      reason: 'Missing active season memberships',
      summary: 'No users found; ownership was not changed.',
      counts: { users: 0, playersOwned: 0 },
    };
  }

  // Isolated repairs need fresh evidence. A failed membership step must never trigger a retry.
  const readLeague = dependencies.fetchLeague ?? fetchLeague;
  const scope = { seasonId, leagueId: manager.context.season?.sourceLeagueId };
  const membership =
    manager.context.membership === undefined
      ? (await observeStandings(manager, seasonId, readLeague)).membership
      : manager.context.membership;
  const blocked = (reason: string): BiwengerSquadsSyncResult => ({
    status: 'blocked',
    reason,
    summary: 'Biwenger ownership retained.',
    counts: { users: users.length, playersOwned: 0 },
  });
  if (!matchesMembership(membership, scope, users))
    return blocked('Unverified active membership or missing team size');
  const received = await manager.phase('retrieve', () =>
    retrieveSquads(users, dependencies, scope)
  );
  const prepared = await manager.phase('prepare', () =>
    prepareOwnership(received, membership, baseline.players)
  );
  if (!prepared.squads) return blocked(prepared.reason);
  const { squads } = prepared;
  const final = await observeStandings(manager, seasonId, readLeague);
  if (!unchangedMembership(membership, final.membership))
    return blocked('Membership or team sizes changed during retrieval');
  const proposal = await manager.phase('compare', async () => compareOwnership(baseline, squads));
  if (!proposal) throw new Error('Incomplete squad coverage.');
  manager.countProposed('ownershipSnapshots', proposal.affected.length ? 1 : 0);
  const counts = { users: users.length, playersOwned: proposal.ownership.length };
  const result = await manager.phase('apply', () => publishRoster(db, proposal));
  if (result.status === 'applied' || result.status === 'unchanged') {
    manager.context.completeOwnershipSeason = seasonId;
    manager.context.verifiedOwners = new Map(
      proposal.ownership.map((row) => [row.player_id, row.owner_id])
    );
    if (result.status === 'unchanged')
      return { status: 'unchanged', summary: 'Current Biwenger ownership verified.', counts };
    manager.countCommitted('ownershipSnapshots');
    return { status: 'updated', summary: 'Current Biwenger ownership synchronized.', counts };
  }
  return {
    status: 'conflict',
    summary: 'Biwenger ownership retained.',
    reason: 'Season, memberships or ownership changed during retrieval',
    counts,
  };
}

export const run = syncBiwengerSquads;
