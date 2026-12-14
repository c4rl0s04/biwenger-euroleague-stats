import type { TransferDecision } from '../../../api/biwenger-board-transfer';
import type { Pool } from 'pg';
import { getBiwengerRunLeague } from '../../../api/biwenger-league-context';
import { CONFIG } from '../../../config';
import type { SyncManager } from '../../manager';
import {
  readBoardPayments,
  readBoardPredictions,
  readBoardTransfer,
  readTransferBids,
} from '../../repositories/board-events';
import { getSeasonActiveUserNames, getSeasonStartDate } from '../../repositories/sync-queries';
import {
  appendBoardBids,
  applyBoardPayments,
  applyBoardPredictions,
  saveBoardTransfer,
} from './apply';
import {
  comparePayments,
  missingBids,
  comparePredictions,
  latestPredictions,
  type PredictionEvent,
} from './compare';
import {
  interpretBoardTransfer,
  prepareBoardPage,
  prepareBoardPayments,
  prepareBoardPredictions,
} from './prepare';
import { defaultBoardDependencies, retrieveBoardPage, type BoardDependencies } from './retrieve';

export { defaultBoardDependencies, type BoardDependencies } from './retrieve';

export interface BiwengerBoardSyncResult {
  summary: string;
  reason?: string;
  status: 'updated' | 'pending' | 'no_work' | 'unchanged' | 'conflict';
  counts: {
    transfers: number;
    lateBids: number;
    pools: number;
    finances: number;
    conflicts: number;
  };
}

export async function syncBiwengerBoard(
  manager: SyncManager,
  dependencies: BoardDependencies = defaultBoardDependencies
): Promise<BiwengerBoardSyncResult> {
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!db || 'release' in db) throw new Error('Board ingestion requires a database pool.');
  const pool = db as Pool;
  if (!seasonId) throw new Error('Canonical sync season was not resolved before board ingestion.');
  const startsAt = await getSeasonStartDate(seasonId, db);
  const seasonStart = startsAt ? Date.parse(`${startsAt}T00:00:00Z`) : NaN;
  if (!Number.isFinite(seasonStart)) {
    throw new Error('Board history requires a valid canonical season start date.');
  }
  const cutoffDate = new Date(
    Math.max(
      seasonStart,
      manager.mode === 'routine' ? Date.now() - 7 * 24 * 60 * 60 * 1000 : seasonStart
    )
  );
  const snapshot = await manager.getBiwengerCompetition();
  const playersList = snapshot.players;
  const teams = snapshot.teams;

  const validUserNames = await manager.phase('compare', () =>
    getSeasonActiveUserNames(seasonId, db)
  );

  manager.log('Fetching full board history');
  let offset = 0;
  const limit = 50;
  let moreTransfers = true;
  let totalTransfers = 0;
  const existingTransfers = new Map<number, Extract<TransferDecision, { kind: 'transfer' }>>();
  let lateBids = 0;
  let bidConflicts = 0;
  let totalPorras = 0;
  let totalFinances = 0;
  let eligible = 0;
  let conflicts = 0;
  const predictions: PredictionEvent[] = [];
  const calendar = new Map((snapshot.rounds ?? []).map((r) => [r.id, r]));
  const resolve = (round: { id: number; name: string }) =>
    manager.resolveRoundId(calendar.get(round.id) ?? round);
  let transfersWithMissingPlayer = 0;
  let skippedInvalidActorTransfers = 0;
  const teamNames = new Set(Object.values(teams).map((team: any) => team.name));

  const leagueId = dependencies.leagueId ?? getBiwengerRunLeague() ?? CONFIG.API.LEAGUE_ID;
  if (!leagueId) {
    throw new Error('BIWENGER_LEAGUE_ID is not defined in .env');
  }

  const transferCtx = { playersList, teamNames, validUserNames };

  while (moreTransfers) {
    manager.log(`Fetching batch (offset: ${offset})`);
    const page = await manager.phase(
      'retrieve',
      () => retrieveBoardPage(dependencies, leagueId, offset, limit),
      offset
    );
    const { events, reachedCutoff, received } = await manager.phase(
      'prepare',
      () => prepareBoardPage(page, cutoffDate),
      offset
    );

    for (const t of events) {
      if (
        ![
          'transfer',
          'market',
          'playerMovements',
          'bettingPool',
          'roundFinished',
          'adminTransfer',
          'loan',
        ].includes(t.type)
      )
        continue;
      if (!t.content && t.type !== 'loan') {
        if (['transfer', 'market', 'playerMovements'].includes(t.type))
          skippedInvalidActorTransfers++;
        continue;
      }
      eligible++;
      if (t.type === 'roundFinished' || t.type === 'adminTransfer' || t.type === 'loan') {
        const date = new Date(t.date * 1000).toISOString();
        const kind = t.type;
        const rows = await manager.phase(
          'prepare',
          () => prepareBoardPayments(kind, t.content, date, resolve),
          t.date
        );
        if (rows.length) {
          const pending = await manager.phase(
            'compare',
            async () => {
              const saved = await readBoardPayments(pool, seasonId, date);
              return comparePayments(
                rows,
                saved.map((row) =>
                  row.type === 'round_bonus' && row.round_id != null && calendar.has(row.round_id)
                    ? { ...row, round_id: resolve(calendar.get(row.round_id)!) }
                    : row
                )
              );
            },
            t.date
          );
          manager.countProposed('finances', pending.length);
          if (pending.length) {
            const committed = await manager.phase(
              'apply',
              () => applyBoardPayments(pool, seasonId, pending),
              t.date
            );
            if (committed) manager.countCommitted('finances', committed, t.date);
            totalFinances += committed;
          }
        }
        continue;
      }

      if (t.type === 'bettingPool') {
        const rows = await manager.phase(
          'prepare',
          () => prepareBoardPredictions(t.content, resolve),
          t.date
        );
        for (const row of rows) predictions.push({ date: t.date, row });
        continue;
      }

      if (Array.isArray(t.content)) {
        const timestamp = t.date;
        const date = new Date(timestamp * 1000).toISOString();
        for (const content of t.content) {
          const entry = await manager.phase(
            'prepare',
            () => interpretBoardTransfer(content, timestamp, date, transferCtx),
            timestamp
          );
          if (entry.kind === 'invalid-actor') skippedInvalidActorTransfers++;
          if (entry.kind !== 'transfer') continue;
          if (entry.missingPlayer) transfersWithMissingPlayer++;
          const stored = await manager.phase(
            'compare',
            () => readBoardTransfer(pool, seasonId, entry.transfer),
            timestamp
          );
          if (!stored) manager.countProposed('transfers', 1);
          if (stored) {
            if (!entry.bids.length) continue;
            const pending = existingTransfers.get(stored);
            if (pending) pending.bids.push(...entry.bids);
            else existingTransfers.set(stored, entry);
            continue;
          }
          if (
            await manager.phase('apply', () => saveBoardTransfer(entry, db, seasonId), timestamp)
          ) {
            manager.countCommitted('transfers', 1, `${timestamp}:${entry.transfer.player_id}`);
            totalTransfers++;
          }
        }
      } else skippedInvalidActorTransfers++;
    }

    if (reachedCutoff) {
      manager.log(`Reached board cutoff ${cutoffDate.toISOString()}; stopping history fetch`);
      moreTransfers = false;
    } else if (received < limit) {
      moreTransfers = false;
    } else {
      offset += limit;
    }
  }

  // The same transfer can span board pages. Validate all its bids before the first write.
  for (const [stored, entry] of Array.from(existingTransfers)) {
    const timestamp = entry.transfer.timestamp;
    const { saved, additions } = await manager.phase(
      'compare',
      async () => {
        const saved = await readTransferBids(pool, seasonId, stored);
        return { saved, additions: missingBids(entry.bids, saved) };
      },
      timestamp
    );
    if (!additions) {
      conflicts++;
      bidConflicts++;
      continue;
    }
    if (!additions.length) continue;
    manager.countProposed('lateBids', additions.length);
    const applied = await manager.phase(
      'apply',
      () => appendBoardBids(pool, seasonId, entry.transfer, stored, saved, additions),
      timestamp
    );
    if (!applied) {
      conflicts++;
      bidConflicts++;
      continue;
    }
    lateBids += additions.length;
    manager.countCommitted('lateBids', additions.length, stored);
  }

  const { rows, ambiguous } = await manager.phase('compare', () => latestPredictions(predictions));
  if (ambiguous)
    manager.warn(`Retained ${ambiguous} conflicting predictions with equal timestamps.`);
  if (rows.length) {
    const pending = await manager.phase('compare', async () =>
      comparePredictions(
        rows,
        await readBoardPredictions(
          pool,
          seasonId,
          rows.map((r) => r.round_id)
        )
      )
    );
    manager.countProposed('predictions', pending.length);
    if (pending.length) {
      const committed = await manager.phase('apply', () =>
        applyBoardPredictions(pool, seasonId, pending)
      );
      if (committed === null) conflicts++;
      else if (committed > 0) {
        manager.countCommitted('predictions', committed, 'board');
        totalPorras += committed;
      }
    }
  }
  if (transfersWithMissingPlayer > 0) {
    (manager.warn || manager.log).call(
      manager,
      `Found ${transfersWithMissingPlayer} transfer(s) for players absent from the Biwenger catalogue`
    );
  }

  if (skippedInvalidActorTransfers > 0) {
    (manager.warn || manager.log).call(
      manager,
      `Skipped ${skippedInvalidActorTransfers} transfers involving actors outside users/market`
    );
  }

  if (cutoffDate.valueOf() === seasonStart && !skippedInvalidActorTransfers) {
    manager.context.fullBoardSeason = seasonId;
  }
  return {
    status: conflicts
      ? 'conflict'
      : ambiguous || skippedInvalidActorTransfers || transfersWithMissingPlayer
        ? 'pending'
        : lateBids || totalTransfers || totalPorras || totalFinances
          ? 'updated'
          : eligible
            ? 'unchanged'
            : 'no_work',
    reason: bidConflicts ? 'Ambiguous or changed transfer bids' : undefined,
    summary: 'Biwenger board history synchronized in a single pagination pass.',
    counts: {
      lateBids,
      transfers: totalTransfers,
      pools: totalPorras,
      finances: totalFinances,
      conflicts,
    },
  };
}

export const run = syncBiwengerBoard;
