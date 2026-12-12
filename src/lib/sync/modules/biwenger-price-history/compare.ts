import { priceHistoryIsFresh, type PriceHistoryBounds } from '../../price-history';
import type { PriceHistoryPlayer, readPriceHistoryState } from '../../repositories/price-history';
import type { preparePriceHistory } from './prepare';

export function selectDuePlayers(
  players: PriceHistoryPlayer[],
  bounds: PriceHistoryBounds,
  now: Date,
  bootstrap: boolean
) {
  return players.filter(
    (player) =>
      bootstrap || !priceHistoryIsFresh(player.checkedAt, player.checkpointBounds, bounds, now)
  );
}

export function comparePriceHistory(
  prepared: ReturnType<typeof preparePriceHistory>,
  expected: Awaited<ReturnType<typeof readPriceHistoryState>>,
  bounds: PriceHistoryBounds,
  playerId: number,
  checkedAt: string
) {
  const saved = new Map(expected?.prices.map((price) => [price.date, price.price]));
  const changes = prepared.prices.filter((price) => saved.get(price.date) !== price.price);
  return { ...prepared, changes, expected, bounds, playerId, checkedAt };
}
