import type { LiveMarketListing } from '../../live/models/live-bidding';

type Listing = Pick<LiveMarketListing, 'playerId' | 'isOwnListing'>;

// A refreshed market supplies new listing objects, even when player IDs are unchanged.
export function createSelectedBidCounter() {
  const counts = new WeakMap<Listing, number>();

  return async (listing: Listing, signal: AbortSignal): Promise<number | null> => {
    if (listing.isOwnListing) return null;
    const known = counts.get(listing);
    if (known !== undefined) return known;

    const response = await fetch(`/api/personal/bids/count?playerId=${listing.playerId}`, {
      cache: 'no-store',
      signal,
    });
    const result = await response.json();
    signal.throwIfAborted();
    if (!response.ok) throw new Error(result.message ?? 'No se pudo consultar el contador.');
    if (
      result?.playerId !== listing.playerId ||
      !Number.isSafeInteger(result.totalBids) ||
      result.totalBids < 0
    )
      throw new Error('No se pudo verificar el contador.');
    counts.set(listing, result.totalBids);
    return result.totalBids;
  };
}
