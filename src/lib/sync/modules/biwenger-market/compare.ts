import type { MarketListing } from '../../../db/mutations/market-listings';
import { sameMarketSnapshot } from '../../repositories/market-listings';

export function compareMarketSnapshot(
  marketDate: string,
  saved: MarketListing[],
  listings: MarketListing[]
) {
  return { marketDate, expected: saved, listings, changed: !sameMarketSnapshot(saved, listings) };
}
