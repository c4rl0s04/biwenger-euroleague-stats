import { getBiwengerRunLeague } from '../../../api/biwenger-league-context';
import { readBiwengerBoardPage } from '../../../api/biwenger-board';
import { interpretBoardTransfer } from '../../../api/biwenger-board-transfer';
import { saveBoardTransfer } from '../../../db/mutations/board-transfer';
import { biwengerFetch } from '../../../api/biwenger-client';
import { CONFIG } from '../../../config';
import { prepareMarketMutations } from '../../../db/mutations/market';
import { prepareBoardPayments, prepareBoardPredictions } from './prepare';
import type { SyncManager } from '../../manager';
import { getSeasonActiveUserNames, getSeasonStartDate } from '../../repositories/sync-queries';

export interface BoardDependencies {
  fetch: typeof biwengerFetch;
  leagueId?: string;
}

export const defaultBoardDependencies: BoardDependencies = {
  fetch: biwengerFetch,
};

export interface BiwengerBoardSyncResult {
  summary: string;
  status: 'updated' | 'pending' | 'no_work';
  counts: {
    transfers: number;
    pools: number;
    finances: number;
  };
}

interface TransferProcessingContext {
  playersList: Record<string, any>;
  teamNames: Set<string>;
  validUserNames: Set<string>;
  onMissingPlayer: () => void;
  onSkippedActor: () => void;
}

export async function syncBiwengerBoard(
  manager: SyncManager,
  dependencies: BoardDependencies = defaultBoardDependencies
): Promise<BiwengerBoardSyncResult> {
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!db) throw new Error('Board ingestion requires a database connection.');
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

  const mutations = prepareMarketMutations(db as any, { seasonId });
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
  let transfersWithMissingPlayer = 0;
  let skippedInvalidActorTransfers = 0;
  const teamNames = new Set(Object.values(teams).map((team: any) => team.name));

  const leagueId = dependencies.leagueId ?? getBiwengerRunLeague() ?? CONFIG.API.LEAGUE_ID;
  if (!leagueId) {
    throw new Error('BIWENGER_LEAGUE_ID is not defined in .env');
  }

  const transferCtx: TransferProcessingContext = {
    playersList,
    teamNames,
    validUserNames,
    onMissingPlayer: () => {
      transfersWithMissingPlayer++;
    },
    onSkippedActor: () => {
      skippedInvalidActorTransfers++;
    },
  };

  while (moreTransfers) {
    manager.log(`Fetching batch (offset: ${offset})`);
    const { data: items } = await manager.phase(
      'retrieve',
      () =>
        readBiwengerBoardPage(dependencies.fetch, leagueId, offset, limit, {
          skipVersionCheck: true,
        }),
      offset
    );

    if (!items || items.length === 0) {
      moreTransfers = false;
      break;
    }

    let reachedCutoff = false;
    for (const t of items) {
      const itemDate = new Date(t.date * 1000);
      if (itemDate < cutoffDate) {
        reachedCutoff = true;
        break;
      }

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
      ) {
        continue;
      }

      if (!t.content && t.type !== 'loan') continue;

      if (t.type === 'roundFinished' || t.type === 'adminTransfer' || t.type === 'loan') {
        const date = new Date(t.date * 1000).toISOString();
        const kind = t.type;
        const rows = await manager.phase(
          'prepare',
          () => prepareBoardPayments(kind, t.content, date),
          t.date
        );
        if (rows.length)
          await manager.phase(
            'apply',
            async () => {
              for (const row of rows) {
                if (await mutations.insertFinance(row)) {
                  totalFinances++;
                  manager.countCommitted('finances');
                }
              }
            },
            t.date
          );
        continue;
      }

      if (t.type === 'bettingPool') {
        const rows = await manager.phase(
          'prepare',
          () => prepareBoardPredictions(t.content, (round) => manager.resolveRoundId(round)),
          t.date
        );
        if (rows.length)
          await manager.phase(
            'apply',
            async () => {
              for (const row of rows) {
                await mutations.insertPorra(row);
                totalPorras++;
                manager.countCommitted('predictions');
              }
            },
            t.date
          );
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
          if (entry.kind === 'invalid-actor') transferCtx.onSkippedActor();
          if (entry.kind !== 'transfer') continue;
          if (entry.missingPlayer) transferCtx.onMissingPlayer();
          if ('release' in db) throw new Error('Board sync requires a pool.');
          await manager.phase('apply', () => saveBoardTransfer(entry, db, seasonId), timestamp);
          manager.countCommitted('transfers');
          totalTransfers++;
        }
      }
    }

    if (reachedCutoff) {
      manager.log(`Reached board cutoff ${cutoffDate.toISOString()}; stopping history fetch`);
      moreTransfers = false;
    } else if (items.length < limit) {
      moreTransfers = false;
    } else {
      offset += limit;
    }
  }

  if (transfersWithMissingPlayer > 0) {
    (manager.warn || manager.log).call(
      manager,
      `Inserted ${transfersWithMissingPlayer} transfers with players missing from playersList`
    );
  }

  if (skippedInvalidActorTransfers > 0) {
    (manager.warn || manager.log).call(
      manager,
      `Skipped ${skippedInvalidActorTransfers} transfers involving actors outside users/market`
    );
  }

  return {
    status:
      skippedInvalidActorTransfers || transfersWithMissingPlayer
        ? 'pending'
        : totalTransfers || totalPorras || totalFinances
          ? 'updated'
          : 'no_work',
    summary: 'Biwenger board history synchronized in a single pagination pass.',
    counts: { transfers: totalTransfers, pools: totalPorras, finances: totalFinances },
  };
}

export const run = syncBiwengerBoard;
