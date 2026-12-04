import type { Pool } from 'pg';
import { z } from 'zod';
import { fetchMarketListings } from '../../../api/biwenger-client';
import {
  applyMarketSnapshot,
  readMarketSnapshot,
  sameMarketSnapshot,
  type MarketListing,
} from '../../../db/mutations/market-listings';
import type { SyncManager } from '../../manager';

const playerId = z.int32().positive();
const price = z.int32().nonnegative();
const sale = z.object({
  player: z.union([playerId, z.object({ id: playerId })]),
  price: price.nullish(),
  value: price.nullish(),
  user: z.object({ id: z.union([z.string().min(1), z.int().positive()]) }).nullish(),
});

const marketSnapshot = z.object({ data: z.object({ sales: z.array(sale) }) });

export interface BiwengerMarketDependencies {
  fetchMarketListings: () => Promise<unknown>;
}

const defaultDependencies: BiwengerMarketDependencies = {
  fetchMarketListings,
};

export interface BiwengerMarketSyncResult {
  summary: string;
  status: 'updated' | 'unchanged' | 'conflict';
  reason?: string;
  counts: {
    listings: number;
    skipped: number;
  };
}

const madridMarketClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  hourCycle: 'h23',
});

export function resolveMarketDate(now = new Date()): string {
  const { year, month, day, hour } = Object.fromEntries(
    madridMarketClock.formatToParts(now).map(({ type, value }) => [type, Number(value)])
  );
  // Use UTC only for calendar arithmetic after resolving the Madrid wall clock.
  const marketDay = Date.UTC(year, month - 1, hour < 5 ? day - 1 : day);
  return new Date(marketDay).toISOString().split('T')[0];
}

export async function syncBiwengerMarket(
  manager: SyncManager,
  overrides?: Partial<BiwengerMarketDependencies>
): Promise<BiwengerMarketSyncResult> {
  const deps = { ...defaultDependencies, ...overrides };
  manager.log('Syncing market listings');

  const { db, seasonId } = manager.context;
  if (!db || 'release' in db || !seasonId)
    throw new Error('Market sync requires a database pool and season.');

  const marketDate = resolveMarketDate();
  manager.log(`Fetching active market listings for market day ${marketDate}`);
  const raw = await manager.phase('retrieve', deps.fetchMarketListings);
  const listings = await manager.phase('prepare', () => prepareMarketListings(raw));

  const saved = await manager.phase('compare', () =>
    readMarketSnapshot(db as Pool, seasonId, marketDate)
  );
  const counts = { listings: listings.length, skipped: 0 };
  if (sameMarketSnapshot(saved, listings)) {
    return { status: 'unchanged', summary: 'Biwenger market snapshot unchanged.', counts };
  }
  const applied = await manager.phase('apply', () =>
    applyMarketSnapshot(db as Pool, seasonId, marketDate, saved, listings)
  );
  if (!applied) {
    return {
      status: 'conflict',
      summary: 'Biwenger market snapshot retained.',
      reason: 'Snapshot changed since comparison',
      counts,
    };
  }
  return { status: 'updated', summary: 'Biwenger market snapshot synchronized.', counts };
}

export function prepareMarketListings(raw: unknown) {
  const response = marketSnapshot.safeParse(raw);
  if (!response.success) throw new Error('Invalid Biwenger market snapshot.');

  const listings = new Map<number, MarketListing>();
  for (const item of response.data.data.sales) {
    const id = typeof item.player === 'number' ? item.player : item.player.id;
    const amount = item.price ?? item.value;
    if (amount == null) throw new Error('Invalid Biwenger market snapshot: missing price.');
    listings.set(id, {
      player_id: id,
      price: amount,
      seller_id: item.user ? String(item.user.id) : null,
    });
  }

  return Array.from(listings.values()).sort((a, b) => a.player_id - b.player_id);
}

export const run = syncBiwengerMarket;
