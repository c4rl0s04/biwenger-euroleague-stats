import {
  isSuccessfulScheduledSnapshot,
  type ScheduledSnapshotScope,
} from '@/features/provider/server';
import { z } from 'zod';
import type { MarketListing } from '../../../db/mutations/market-listings';

const playerId = z.int32().positive();
const price = z.int32().nonnegative();
const sale = z.object({
  player: z.union([playerId, z.object({ id: playerId })]),
  price: price.nullish(),
  value: price.nullish(),
  user: z.object({ id: z.union([z.string().min(1), z.int().positive()]) }).nullish(),
});

const marketSnapshot = z.object({ data: z.object({ sales: z.array(sale) }) });

export function prepareMarketListings(raw: unknown, scope: ScheduledSnapshotScope) {
  if (!isSuccessfulScheduledSnapshot(raw, 'market', scope))
    throw new Error('Invalid Biwenger market snapshot.');
  const response = marketSnapshot.safeParse(raw);
  if (!response.success) throw new Error('Invalid Biwenger market snapshot.');

  const listings = new Map<number, MarketListing>();
  for (const item of response.data.data.sales) {
    const id = typeof item.player === 'number' ? item.player : item.player.id;
    const amount = item.price ?? item.value;
    if (amount == null) throw new Error('Invalid Biwenger market snapshot: missing price.');
    const row = {
      player_id: id,
      price: amount,
      seller_id: item.user ? String(item.user.id) : null,
    };
    const previous = listings.get(id);
    if (previous && (previous.price !== row.price || previous.seller_id !== row.seller_id)) {
      return null;
    }
    listings.set(id, row);
  }

  return Array.from(listings.values()).sort((a, b) => a.player_id - b.player_id);
}
