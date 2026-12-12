import type { InsertInitialSquadParams } from '../../../db/mutations/users';
import type { InitialSquadInputs } from '../../repositories/initial-squads';

export interface TransferHistoryItem {
  timestamp: number | string;
  player_id: number;
  vendedor: string;
  comprador: string;
}

/**
 * Pure backtracking simulation.
 * Reconstructs initial squads (at time 0) by taking current squads and running transfer history in reverse:
 * - If user SOLD a player during the season: they owned the player before the sale -> ADD to squad.
 * - If user BOUGHT a player during the season: they didn't own the player before the purchase -> REMOVE from squad.
 */
export function simulateBacktracking(
  currentSquads: Map<string, Set<number>>,
  userNameToId: Map<string, string>,
  transfers: TransferHistoryItem[]
): Map<string, Set<number>> {
  // Deep copy squads so we don't mutate input
  const squads = new Map<string, Set<number>>();
  currentSquads.forEach((players, userId) => {
    squads.set(userId, new Set(players));
  });

  for (const tx of transfers) {
    const playerId = tx.player_id;
    const sellerName = String(tx.vendedor);
    const buyerName = String(tx.comprador);

    const sellerId = userNameToId.get(sellerName) || sellerName;
    const buyerId = userNameToId.get(buyerName) || buyerName;

    const isBuyerTracked = squads.has(buyerId);
    const isSellerTracked = squads.has(sellerId);

    if (isBuyerTracked) {
      const squad = squads.get(buyerId);
      if (squad && squad.has(playerId)) {
        squad.delete(playerId);
      }
    }

    if (isSellerTracked) {
      const squad = squads.get(sellerId);
      if (squad) {
        squad.add(playerId);
      }
    }
  }

  return squads;
}

export function prepareInitialSquads(inputs: InitialSquadInputs) {
  const byUser = new Map(inputs.users.map(({ id }) => [id, new Set<number>()]));
  const byName = new Map(inputs.users.map(({ id, name }) => [name, id]));
  for (const { owner_id, player_id } of inputs.ownership) byUser.get(owner_id)?.add(player_id);
  const inferred = simulateBacktracking(byUser, byName, inputs.transfers);
  const prices = new Map(inputs.prices.map(({ player_id, price }) => [player_id, price]));
  const rows: InsertInitialSquadParams[] = [];
  let missingPrices = 0;
  inferred.forEach((players, user_id) => {
    for (const player_id of Array.from(players)) {
      const price = prices.get(player_id);
      if (price == null) missingPrices++;
      else rows.push({ user_id, player_id, price });
    }
  });
  const unrecognizedOwners = inputs.ownership.filter(
    ({ owner_id }) => !byUser.has(owner_id)
  ).length;
  return {
    rows,
    missingPrices,
    ambiguousManagers: byName.size !== byUser.size,
    unrecognizedOwners,
  };
}
