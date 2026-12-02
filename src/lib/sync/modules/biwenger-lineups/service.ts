import type { Pool } from 'pg';
import { fetchPlayerDetails, fetchRoundsLeague } from '../../../api/biwenger-client';
import { replaceLineupSnapshot } from '../../../db/mutations/lineups';
import type { SyncManager } from '../../manager';
import { getExistingPlayerSeasonMap } from '../../repositories/sync-queries';
import { prepareLatePlayer, saveCataloguePlayer } from '../biwenger-catalog';
import { prepareLineups } from './prepare';

export interface LineupsDependencies {
  replaceSnapshot?: typeof replaceLineupSnapshot;
  fetchRoundsLeague?: (roundId: number) => Promise<unknown>;
  fetchPlayerDetails?: (playerId: number) => Promise<unknown>;
  readKnownPlayers?: typeof getExistingPlayerSeasonMap;
  savePlayer?: typeof saveCataloguePlayer;
}

export async function syncBiwengerLineups(
  manager: SyncManager,
  round: { id: number; name: string; status: string; dbId?: number },
  _playersListInput?: unknown,
  dependencies: LineupsDependencies = {}
) {
  const counts = { insertedCount: 0, fetchedManagers: 0, acceptedLineups: 0, persistedResults: 0 };
  if (round.status !== 'finished' && round.status !== 'active') {
    manager.log('Skipping lineups (round not finished/active).');
    return counts;
  }
  const { db, seasonId } = manager.context;
  if (!db || 'release' in db || !seasonId)
    throw new Error('Lineups require a database pool and season.');
  const dbRoundId = manager.resolveRoundId
    ? manager.resolveRoundId(round)
    : (round.dbId ?? round.id);
  const getRound = dependencies.fetchRoundsLeague ?? fetchRoundsLeague;
  const readPlayers = dependencies.readKnownPlayers ?? getExistingPlayerSeasonMap;
  const getPlayer = dependencies.fetchPlayerDetails ?? fetchPlayerDetails;
  const savePlayer = dependencies.savePlayer ?? saveCataloguePlayer;
  const replaceSnapshot = dependencies.replaceSnapshot ?? replaceLineupSnapshot;
  const raw = await manager.phase('retrieve', () => getRound(round.id), round.id);
  const { fetchedManagers, snapshots } = await manager.phase(
    'prepare',
    () =>
      prepareLineups(raw, {
        id: dbRoundId,
        name: round.name,
        finalized: round.status === 'finished',
      }),
    dbRoundId
  );
  counts.fetchedManagers = fetchedManagers;
  if (!snapshots.length) return counts;
  const missingIds = await manager.phase(
    'compare',
    async () => {
      const knownPlayers = await readPlayers(seasonId, db);
      return new Set(
        snapshots
          .flatMap(({ rows }) => rows.map(({ player_id }) => player_id))
          .filter((id) => !knownPlayers.has(id))
      );
    },
    dbRoundId
  );
  const latePlayers = new Map<number, ReturnType<typeof prepareLatePlayer>>();
  const unavailable = new Set<number>();
  for (const id of Array.from(missingIds)) {
    try {
      const details = await manager.phase('retrieve', () => getPlayer(id), id);
      latePlayers.set(id, await manager.phase('prepare', () => prepareLatePlayer(details, id), id));
    } catch {
      unavailable.add(id);
      manager.warn(
        `Lineup player ${id} could not be repaired for round ${dbRoundId}; affected snapshots retained.`
      );
    }
  }

  await manager.phase(
    'apply',
    async () => {
      for (const { row, biography } of Array.from(latePlayers.values())) {
        await savePlayer(db as Pool, seasonId, row, biography, true);
        manager.countCommitted('latePlayers');
      }
      for (const { user, rows, result } of snapshots) {
        if (rows.some(({ player_id }) => unavailable.has(player_id))) continue;
        await replaceSnapshot(db as Pool, seasonId, user.id, dbRoundId, rows, result, user);
        manager.countCommitted('lineupSnapshots');
        counts.insertedCount += rows.length;
        counts.acceptedLineups++;
        if (result) counts.persistedResults++;
      }
    },
    dbRoundId
  );
  return counts;
}

export const run = syncBiwengerLineups;
