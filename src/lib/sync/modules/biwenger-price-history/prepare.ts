import { parsePlayerPriceHistory, type PriceHistoryBounds } from '../../price-history';
import { parseBiwengerPlayerBiography } from '../biwenger-catalog/biography';

export function preparePriceHistory(
  response: unknown,
  playerId: number,
  bounds: PriceHistoryBounds,
  today: string
) {
  return {
    prices: parsePlayerPriceHistory(response, playerId, bounds, today),
    biography: parseBiwengerPlayerBiography(response, playerId),
  };
}
