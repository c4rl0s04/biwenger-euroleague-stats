import type { OwnerAssignment, OwnershipBaseline } from '../../repositories/ownership';

export function compareOwnership(expected: OwnershipBaseline, ownership: OwnerAssignment[]) {
  const current = expected.players.filter((row) => row.owner_id !== null);
  const changed =
    current.length !== ownership.length ||
    current.some(
      (row, i) => row.player_id !== ownership[i].player_id || row.owner_id !== ownership[i].owner_id
    );
  return { expected, ownership, changed };
}
