import {
  isSuccessfulScheduledSnapshot,
  parseScheduledSquad,
  snapshotCoverage,
} from '@/features/provider/server';
import type { SyncExecutionContext } from '../../context';
import type { retrieveSquads } from './retrieve';

export function prepareOwnership(
  received: Awaited<ReturnType<typeof retrieveSquads>>,
  membership: NonNullable<SyncExecutionContext['membership']>,
  saved: readonly { owner_id: string | null }[]
) {
  const squads = [];
  const owners = new Set(saved.map((row) => row.owner_id));
  for (const { userId, observation } of received) {
    const { payload } = observation;
    const parsed = parseScheduledSquad(payload);
    if (!parsed.success) throw new Error(`Failed to synchronize squad for user ${userId}.`);
    const scope = {
      seasonId: membership.seasonId,
      leagueId: membership.leagueId,
      resource: 'squad' as const,
      managerId: userId,
    };
    const coverage = snapshotCoverage(observation, scope);
    const { id, players } = parsed.data.data;
    if (
      coverage === 'incompatible' ||
      !isSuccessfulScheduledSnapshot(payload, 'squad', scope) ||
      String(id) !== userId
    )
      return { reason: 'Unverified roster scope' };
    const playerIds = Array.from(new Set(players.map((player) => player.id)));
    if (playerIds.length !== membership.sizes.get(userId))
      return { reason: 'Roster size differs from standings' };
    if (!playerIds.length && owners.has(userId) && coverage !== 'complete')
      return { reason: 'Unconfirmed empty roster' };
    squads.push({ userId, playerIds });
  }
  return { squads };
}
