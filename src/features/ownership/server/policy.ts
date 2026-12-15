import { isDeepStrictEqual } from 'node:util';

export interface OwnershipBaseline {
  seasonId: string;
  season:
    | {
        source_league_id: string | null;
        status: string;
        is_sync_enabled: boolean | null;
        version: string;
      }
    | undefined;
  users: { id: string; version: string }[];
  players: { player_id: number; owner_id: string | null; version: string }[];
}

export interface OwnershipProposal {
  expected: OwnershipBaseline;
  ownership: { player_id: number; owner_id: string }[];
  affected: number[];
}

export interface SquadObservation {
  userId: string;
  playerIds: readonly number[];
}

export function eligibleSeason({ season }: OwnershipBaseline, leagueId: string | undefined) {
  return Boolean(
    season &&
    leagueId?.trim() &&
    season.source_league_id === leagueId &&
    season.status === 'active' &&
    season.is_sync_enabled !== false
  );
}

export function sameBaseline(expected: OwnershipBaseline, current: OwnershipBaseline) {
  return isDeepStrictEqual(expected, current);
}

export function compareOwnership(
  expected: OwnershipBaseline,
  squads: readonly SquadObservation[]
): OwnershipProposal | null {
  const remaining = new Set(expected.users.map((user) => user.id));
  if (
    !remaining.size ||
    remaining.size !== expected.users.length ||
    !expected.seasonId ||
    !eligibleSeason(expected, expected.season?.source_league_id ?? undefined)
  )
    return null;
  const incoming = new Map<number, string>();
  for (const { userId, playerIds } of squads) {
    if (!remaining.delete(userId)) return null;
    for (const id of playerIds) {
      if (incoming.has(id) && incoming.get(id) !== userId)
        throw new Error(`Failed to synchronize squad for user ${userId}.`, {
          cause: new Error('Biwenger returned the same player in multiple squads.'),
        });
      incoming.set(id, userId);
    }
  }
  if (remaining.size) return null;
  const affected = new Set(incoming.keys());
  for (const { player_id, owner_id } of expected.players) {
    if ((incoming.get(player_id) ?? null) === owner_id) affected.delete(player_id);
    else affected.add(player_id);
  }
  const ownership = Array.from(incoming, ([player_id, owner_id]) => ({ player_id, owner_id })).sort(
    (a, b) => a.player_id - b.player_id
  );
  return { expected, ownership, affected: Array.from(affected).sort((a, b) => a - b) };
}
