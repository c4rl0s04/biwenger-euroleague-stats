import type { Pool } from 'pg';
import { getBiwengerRunLeague } from '../../../api/biwenger-league-context';
import { CONFIG } from '../../../config';
import type { SyncManager } from '../../manager';
import {
  readBoardPayments,
  readBoardPredictions,
  readBoardTransfer,
} from '../../repositories/board-events';
import { getSeasonActiveUserNames, getSeasonStartDate } from '../../repositories/sync-queries';
import { applyBoardPayments, applyBoardPredictions, saveBoardTransfer } from './apply';
import { comparePayments, comparePredictions, predictionKey } from './compare';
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
  status: 'updated' | 'pending' | 'no_work' | 'unchanged' | 'conflict';
  counts: {
    transfers: number;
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
  let totalPorras = 0;
  let totalFinances = 0;
  let eligible = 0;
  let conflicts = 0;
  const seenPredictions = new Set<string>();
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
          () => prepareBoardPayments(kind, t.content, date),
          t.date
        );
        if (rows.length) {
          const pending = await manager.phase(
            'compare',
            async () => comparePayments(rows, await readBoardPayments(pool, seasonId, date)),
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
          () => prepareBoardPredictions(t.content, (round) => manager.resolveRoundId(round)),
          t.date
        );
        const latest = rows.filter((row) => !seenPredictions.has(predictionKey(row)));
        latest.forEach((row) => seenPredictions.add(predictionKey(row)));
        if (latest.length) {
          const pending = await manager.phase(
            'compare',
            async () =>
              comparePredictions(
                latest,
                await readBoardPredictions(
                  pool,
                  seasonId,
                  latest.map((row) => row.round_id)
                )
              ),
            t.date
          );
          manager.countProposed('predictions', pending.length);
          if (pending.length) {
            const committed = await manager.phase(
              'apply',
              () => applyBoardPredictions(pool, seasonId, pending),
              t.date
            );
            if (committed === null) conflicts++;
            else if (committed > 0) {
              manager.countCommitted('predictions', committed, t.date);
              totalPorras += committed;
            }
          }
        }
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
          if (stored) continue;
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
      : skippedInvalidActorTransfers || transfersWithMissingPlayer
        ? 'pending'
        : totalTransfers || totalPorras || totalFinances
          ? 'updated'
          : eligible
            ? 'unchanged'
            : 'no_work',
    summary: 'Biwenger board history synchronized in a single pagination pass.',
    counts: { transfers: totalTransfers, pools: totalPorras, finances: totalFinances, conflicts },
  };
}

export const run = syncBiwengerBoard;
