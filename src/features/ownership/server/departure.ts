import type { PublicationResult } from '../public';

export interface SellerScope {
  seasonId: string;
  leagueId: string;
}
export interface SellerSnapshot extends SellerScope {
  playerId: number;
  ownerId: string;
  version: string;
}

interface Departure {
  scope: SellerScope;
  snapshot: SellerSnapshot | null;
  playerId: number;
  ownerId: string;
  acknowledged: boolean;
  departed: boolean;
}

export type ClearConfirmedOwner = (
  playerId: number,
  ownerId: string,
  guard: SellerScope & { version: string }
) => Promise<boolean>;

export async function publishDeparture(
  input: Departure,
  clear: ClearConfirmedOwner
): Promise<PublicationResult> {
  const { scope, snapshot, playerId, ownerId } = input;
  if (
    !input.acknowledged ||
    !input.departed ||
    !snapshot?.version ||
    !scope.seasonId ||
    !scope.leagueId.trim() ||
    !ownerId
  )
    return { status: 'insufficient', affected: [] };
  if (
    snapshot.seasonId !== scope.seasonId ||
    snapshot.leagueId !== scope.leagueId ||
    snapshot.playerId !== playerId ||
    snapshot.ownerId !== ownerId ||
    !(await clear(playerId, ownerId, { ...scope, version: snapshot.version }))
  )
    return { status: 'conflict', affected: [] };
  return { status: 'applied', affected: [playerId] };
}
