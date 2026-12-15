import type { Pool } from 'pg';
import { readMarketSnapshot } from '../../repositories/market-listings';
import { applyMarketProposal } from './apply';
import { compareMarketSnapshot } from './compare';
import { prepareMarketListings } from './prepare';
import { fetchMarketListings, resolveMarketDate } from './retrieve';
export { resolveMarketDate } from './retrieve';
import type { SyncManager } from '../../manager';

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
  const listings = await manager.phase('prepare', () =>
    prepareMarketListings(raw, { seasonId, leagueId: manager.context.season?.sourceLeagueId })
  );

  if (listings === null) {
    return {
      status: 'conflict',
      reason: 'Conflicting listings for the same player and market day',
      summary: 'Biwenger market snapshot retained.',
      counts: { listings: 0, skipped: 1 },
    };
  }
  const proposal = await manager.phase('compare', async () => {
    const saved = await readMarketSnapshot(db as Pool, seasonId, marketDate);
    return compareMarketSnapshot(marketDate, saved, listings);
  });
  manager.countProposed('marketSnapshots', proposal.changed ? 1 : 0);
  const counts = { listings: listings.length, skipped: 0 };
  if (!proposal.changed) {
    return { status: 'unchanged', summary: 'Biwenger market snapshot unchanged.', counts };
  }
  const applied = await manager.phase('apply', () =>
    applyMarketProposal(db as Pool, seasonId, proposal)
  );
  if (!applied) {
    return {
      status: 'conflict',
      summary: 'Biwenger market snapshot retained.',
      reason: 'Snapshot changed since comparison',
      counts,
    };
  }
  manager.countCommitted('marketSnapshots', 1, marketDate);
  return { status: 'updated', summary: 'Biwenger market snapshot synchronized.', counts };
}

export const run = syncBiwengerMarket;
