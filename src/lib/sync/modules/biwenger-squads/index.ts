import type { Pool } from 'pg';
import { captureOwnership } from '../../repositories/ownership';

import type { SyncManager } from '../../manager';
import { applyOwnership } from './apply';
import { compareOwnership } from './compare';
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
  if (!db || 'release' in db || !seasonId)
    throw new Error('Squad sync requires a database and a resolved season.');
  manager.log('Syncing squads and ownership');

  delete manager.context.completeOwnershipSeason;
  const baseline = await manager.phase('compare', () => captureOwnership(db as Pool, seasonId));
  const { season, users } = baseline;
  if (
    !season?.source_league_id ||
    season.status !== 'active' ||
    season.is_sync_enabled === false ||
    season.source_league_id !== manager.context.season?.sourceLeagueId
  ) {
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

  const received = await manager.phase('retrieve', () => retrieveSquads(users, dependencies));
  const ownership = await manager.phase('prepare', () => prepareOwnership(received));
  const proposal = await manager.phase('compare', async () =>
    compareOwnership(baseline, ownership)
  );
  manager.countProposed('ownershipSnapshots', proposal.changed ? 1 : 0);
  const counts = { users: users.length, playersOwned: ownership.length };
  const applied = await manager.phase('apply', () =>
    applyOwnership(db as Pool, seasonId, proposal)
  );
  if (applied) {
    manager.context.completeOwnershipSeason = seasonId;
    if (!proposal.changed)
      return { status: 'unchanged', summary: 'Current Biwenger ownership verified.', counts };
    manager.countCommitted('ownershipSnapshots');
  }
  return applied
    ? { status: 'updated', summary: 'Current Biwenger ownership synchronized.', counts }
    : {
        status: 'conflict',
        summary: 'Biwenger ownership retained.',
        reason: 'Season, memberships or ownership changed during retrieval',
        counts,
      };
}

export const run = syncBiwengerSquads;
