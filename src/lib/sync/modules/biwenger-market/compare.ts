import type { MarketListing } from '../../../db/mutations/market-listings';
import { sameMarketSnapshot } from '../../repositories/market-listings';

export function compareMarketSnapshot(
  marketDate: string,
  saved: MarketListing[],
  listings: MarketListing[]
) {
  const ids = new Set(listings.map((row) => row.player_id));
  const removesListings = saved.some((row) => !ids.has(row.player_id));
  return {
    removesListings,
    marketDate,
    expected: saved,
    listings,
    changed: !sameMarketSnapshot(saved, listings),
  };
}

export function hasSellerConflict(listings: MarketListing[], owners: ReadonlyMap<number, string>) {
  return listings.some((row) => (owners.get(row.player_id) ?? null) !== row.seller_id);
}
