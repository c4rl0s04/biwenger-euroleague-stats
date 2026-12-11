import type { Pool } from 'pg';
import {
  createPriceHistoryMutations,
  type PriceHistoryMutations,
} from '../../../db/mutations/price-history';
import type { SyncManager, SyncStepResult } from '../../manager';
import { validatePriceHistoryBounds } from '../../price-history';
import {
  createPriceHistoryRepository,
  readPriceHistoryState,
  type PriceHistoryRepository,
} from '../../repositories/price-history';
import { applyPriceHistory, applyPriceHistoryWith } from './apply';
import { comparePriceHistory, selectDuePlayers } from './compare';
import { preparePriceHistory } from './prepare';
import { fetchPlayerDetails } from './retrieve';

export interface PriceHistoryDependencies {
  fetchHistory: (playerId: number) => Promise<unknown>;
  repository: PriceHistoryRepository & PriceHistoryMutations;
  readState: typeof readPriceHistoryState;
  now: () => Date;
}

export async function syncBiwengerPriceHistory(
  manager: SyncManager,
  overrides: Partial<PriceHistoryDependencies> = {}
): Promise<SyncStepResult> {
  const { db, seasonId } = manager.context;
  if (!db || !seasonId || 'release' in db)
    throw new Error('Price history requires a resolved sync database and season.');
  const deps: PriceHistoryDependencies = {
    fetchHistory: fetchPlayerDetails,
    repository: { ...createPriceHistoryRepository(db), ...createPriceHistoryMutations(db) },
    readState: readPriceHistoryState,
    now: () => new Date(),
    ...overrides,
  };
  const now = deps.now();
  const today = now.toISOString().slice(0, 10);
  const { bounds, players } = await manager.phase('compare', () => deps.repository.load(seasonId));
  validatePriceHistoryBounds(bounds);
  const due = selectDuePlayers(players, bounds, now, manager.mode === 'bootstrap');
  if (manager.mode === 'bootstrap' && due.length) {
    // An interrupted forced refresh must remain due even when its old checkpoint was fresh.
    await manager.phase(
      'apply',
      () =>
        deps.repository.invalidateCheckpoints(
          seasonId,
          due.map(({ playerId }) => playerId)
        ),
      'bootstrap-checkpoints'
    );
  }
  const counts = {
    players: players.length,
    fetched: 0,
    skipped: players.length - due.length,
    inserted: 0,
    corrected: 0,
    unchanged: 0,
    empty: 0,
    failed: 0,
    conflicts: 0,
    biographies: 0,
  };
  manager.log(`Reconciling price history for ${due.length}/${players.length} season players`);
  let next = 0;
  let firstFailure: unknown;
  // Bounded reads retain the provider client's pacing and 429 backoff. Never open a DB
  // transaction while waiting for the network. Each player commits atomically and is resumable.
  await Promise.all(
    Array.from({ length: Math.min(2, due.length) }, async () => {
      while (next < due.length) {
        const player = due[next++];
        try {
          const response = await manager.phase(
            'retrieve',
            () => deps.fetchHistory(player.playerId),
            player.playerId
          );
          const prepared = await manager.phase(
            'prepare',
            () => preparePriceHistory(response, player.playerId, bounds, today),
            player.playerId
          );
          const proposal = await manager.phase(
            'compare',
            async () => {
              const state = await deps.readState(
                db,
                seasonId,
                player.playerId,
                prepared.prices.map(({ date }) => date)
              );
              return comparePriceHistory(
                prepared,
                state,
                bounds,
                player.playerId,
                now.toISOString()
              );
            },
            player.playerId
          );
          manager.countProposed('priceDates', proposal.changes.length);
          manager.countProposed('checkpoints', 1);
          if (proposal.biography) manager.countProposed('biographies', 1);
          const result = await manager.phase(
            'apply',
            () =>
              overrides.repository
                ? applyPriceHistoryWith(db, seasonId, proposal, overrides.repository)
                : applyPriceHistory(db as Pool, seasonId, proposal),
            player.playerId
          );
          if (!result) {
            counts.conflicts++;
            manager.warn(
              `Price history changed during comparison for player ${player.playerId}; retry remains due.`
            );
            continue;
          }
          manager.countCommitted('checkpoints', 1, player.playerId);
          const changedDates = result.inserted + result.corrected;
          if (changedDates) manager.countCommitted('priceDates', changedDates, player.playerId);
          if (result.biographyUpdated) {
            manager.countCommitted('biographies', 1, player.playerId);
            counts.biographies++;
          }
          counts.fetched++;
          counts.inserted += result.inserted;
          counts.corrected += result.corrected;
          counts.unchanged += result.unchanged;
          if (!prepared.prices.length) counts.empty++;
        } catch (error) {
          if (counts.failed === 0) firstFailure = error;
          counts.failed++;
          // Do not expose provider payloads, credentials or SQL parameters in diagnostics.
          manager.warn(`Price history failed for player ${player.playerId}; retry remains due.`);
        }
        const completed = counts.fetched + counts.failed + counts.conflicts;
        if (completed % 25 === 0 || completed === due.length) {
          manager.log(`Price history progress: ${completed}/${due.length}`);
        }
      }
    })
  );
  manager.log(`Price history counts: ${JSON.stringify(counts)}`);
  if (counts.failed) {
    throw new Error(
      `Price history reconciliation failed for ${counts.failed} player(s); rerun the step.`,
      { cause: firstFailure }
    );
  }
  return {
    summary: 'Available provider price history reconciled.',
    status: counts.conflicts
      ? 'conflict'
      : !due.length
        ? 'no_work'
        : counts.inserted || counts.corrected || counts.biographies
          ? 'updated'
          : 'unchanged',
    counts,
  };
}

export const run = syncBiwengerPriceHistory;
