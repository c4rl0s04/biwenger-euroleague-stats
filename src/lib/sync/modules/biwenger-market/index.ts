import { readScheduledSnapshot, snapshotCoverage } from '@/features/provider/server';
import type { Pool } from 'pg';
import { readMarketSnapshot } from '../../repositories/market-listings';
import { applyMarketProposal } from './apply';
import { compareMarketSnapshot, hasSellerConflict } from './compare';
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
  status: 'blocked' | 'updated' | 'unchanged' | 'conflict';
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
  const request = {
    resource: 'market' as const,
    marketDate,
    seasonId,
    leagueId: manager.context.season?.sourceLeagueId,
  };
  const observation = await manager.phase('retrieve', () =>
    readScheduledSnapshot(deps.fetchMarketListings, request)
  );
  const crossedDay = resolveMarketDate() !== marketDate;
  const listings = await manager.phase('prepare', () =>
    prepareMarketListings(observation.payload, request)
  );

  if (listings === null) {
    return {
      status: 'conflict',
      reason: 'Conflicting listings for the same player and market day',
      summary: 'Biwenger market snapshot retained.',
      counts: { listings: 0, skipped: 1 },
    };
  }
  const counts = { listings: listings.length, skipped: 0 };
  const coverage = snapshotCoverage(observation, request);
  if (crossedDay || coverage === 'incompatible')
    return {
      status: 'blocked',
      reason: crossedDay ? 'Market day changed during retrieval' : 'Incompatible market scope',
      summary: 'Biwenger market snapshot retained.',
      counts,
    };
  const { verifiedOwners, completeOwnershipSeason } = manager.context;
  if (
    completeOwnershipSeason === seasonId &&
    verifiedOwners &&
    hasSellerConflict(listings, verifiedOwners)
  ) {
    return {
      status: 'blocked',
      reason: 'Seller differs from current roster evidence',
      summary: 'Biwenger market snapshot retained.',
      counts,
    };
  }
  const proposal = await manager.phase('compare', async () => {
    const saved = await readMarketSnapshot(db as Pool, seasonId, marketDate);
    return compareMarketSnapshot(marketDate, saved, listings);
  });
  if (proposal.removesListings && coverage !== 'complete')
    return {
      status: 'blocked',
      reason: 'Unverified sales coverage',
      summary: 'Biwenger market snapshot retained.',
      counts,
    };
  manager.countProposed('marketSnapshots', proposal.changed ? 1 : 0);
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
