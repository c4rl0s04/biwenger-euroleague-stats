import {
  readScheduledSnapshot,
  snapshotCoverage,
  parseScheduledLeague,
  type ScheduledSnapshotScope,
} from '@/features/provider/server';
import { CONFIG } from '../config';
import type { SyncManager } from './manager';
import type { SyncExecutionContext } from './context';

function scheduledActor() {
  return CONFIG.API.USER_ID || process.env.BIWENGER_USER_ID?.trim();
}

export async function observeStandings(
  manager: SyncManager,
  seasonId: string,
  read: () => Promise<unknown>
) {
  const request = {
    resource: 'standings' as const,
    seasonId,
    leagueId: manager.context.season?.sourceLeagueId,
  };
  const observation = await manager.phase('retrieve', () => readScheduledSnapshot(read, request));
  return manager.phase('prepare', () => {
    const { members, membership } = parseScheduledLeague(
      observation.payload,
      request,
      scheduledActor()
    );
    const coverage = snapshotCoverage(observation, request);
    return { members, coverage, membership: coverage === 'incompatible' ? null : membership };
  });
}

type Membership = NonNullable<SyncExecutionContext['membership']>;
export function matchesMembership(
  membership: SyncExecutionContext['membership'],
  scope: ScheduledSnapshotScope,
  users: { id: string }[]
): membership is Membership {
  return (
    !!membership &&
    membership.actor === scheduledActor() &&
    membership.seasonId === scope.seasonId &&
    membership.leagueId === scope.leagueId &&
    membership.sizes.size === users.length &&
    users.every(({ id }) => membership.sizes.get(id) !== undefined)
  );
}

export function unchangedMembership(before: Membership, after: Membership | null) {
  return (
    !!after &&
    before.leagueId === after.leagueId &&
    before.actor === after.actor &&
    before.seasonId === after.seasonId &&
    before.sizes.size === after.sizes.size &&
    Array.from(before.sizes).every(
      ([id, size]) => size !== undefined && after.sizes.get(id) === size
    )
  );
}
