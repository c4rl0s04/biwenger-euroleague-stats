import { sourcePriority, type RoundSource } from '../../rounds';
import type { Pool } from 'pg';
import { fetchPlayerDetails, fetchRoundsLeague } from './retrieve';
import { replaceLineupSnapshot } from '../../../db/mutations/lineups';
import type { SyncManager } from '../../manager';
import { getSeasonPlayerIds } from '../../repositories/sync-queries';
import { prepareLatePlayer, saveCataloguePlayer } from '../biwenger-catalog';
import { prepareLineups } from './prepare';
import { compareLineups, reconcileRoundSources } from './compare';
import { applyLineupProposal } from './apply';
import { readLineupSnapshots } from '../../repositories/lineup-snapshots';

export interface LineupsDependencies {
  replaceSnapshot?: (...args: Parameters<typeof replaceLineupSnapshot>) => Promise<boolean | void>;
  readSnapshots?: typeof readLineupSnapshots;
  fetchRoundsLeague?: (roundId: number) => Promise<unknown>;
  fetchPlayerDetails?: (playerId: number) => Promise<unknown>;
  readKnownPlayers?: typeof getSeasonPlayerIds;
  savePlayer?: typeof saveCataloguePlayer;
}

export async function syncBiwengerLineups(
  manager: SyncManager,
  round: {
    id: number;
    name: string;
    status: string;
    dbId?: number;
    sources?: RoundSource[];
  },
  dependencies: LineupsDependencies = {}
) {
  const counts = {
    insertedCount: 0,
    fetchedManagers: 0,
    acceptedLineups: 0,
    persistedResults: 0,
    conflicts: 0,
    changed: 0,
  };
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
  const readPlayers = dependencies.readKnownPlayers ?? getSeasonPlayerIds;
  const getPlayer = dependencies.fetchPlayerDetails ?? fetchPlayerDetails;
  const savePlayer = dependencies.savePlayer ?? saveCataloguePlayer;
  const replaceSnapshot = dependencies.replaceSnapshot ?? replaceLineupSnapshot;
  const sources: (ReturnType<typeof prepareLineups> & { priority: number })[] = [];
  for (const source of round.sources ?? [{ id: round.id, postponed: false }]) {
    const { id } = source;
    const raw = await manager.phase('retrieve', () => getRound(id), id);
    const prepared = await manager.phase(
      'prepare',
      () =>
        prepareLineups(raw, {
          id: dbRoundId,
          name: round.name,
          finalized: round.status === 'finished',
        }),
      id
    );
    for (const [managerId, reason] of Array.from(prepared.invalid)) {
      manager.warn(`Biwenger round ${id}: skipped manager ${managerId} (${reason}).`);
    }
    sources.push({ ...prepared, priority: sourcePriority(source) });
  }
  const { fetchedManagers, snapshots, conflicts, fallback } = await manager.phase(
    'compare',
    () => reconcileRoundSources(sources, round.status === 'finished'),
    dbRoundId
  );
  for (const id of conflicts)
    manager.warn(
      `Lineup for manager ${id} in round ${dbRoundId} retained: conflicting sources ${round.sources?.map((s) => s.id).join(',')}.`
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
  const latePlayers: ReturnType<typeof prepareLatePlayer>[] = [];
  const unavailable = new Set<number>();
  for (const id of Array.from(missingIds)) {
    try {
      const details = await manager.phase('retrieve', () => getPlayer(id), id);
      latePlayers.push(await manager.phase('prepare', () => prepareLatePlayer(details, id), id));
    } catch {
      unavailable.add(id);
      manager.warn(
        `Lineup player ${id} could not be repaired for round ${dbRoundId}; affected snapshots retained.`
      );
    }
  }

  const proposals = await manager.phase(
    'compare',
    async () => {
      const saved = await (dependencies.readSnapshots ?? readLineupSnapshots)(
        db as Pool,
        seasonId,
        dbRoundId,
        snapshots.map(({ user }) => user.id)
      );
      return compareLineups(snapshots, saved, unavailable, fallback);
    },
    dbRoundId
  );
  manager.countProposed('latePlayers', latePlayers.length);
  manager.countProposed(
    'lineupSnapshots',
    proposals.filter((proposal) => proposal.changed && !proposal.reason).length
  );
  for (const { row, biography } of latePlayers) {
    await manager.phase(
      'apply',
      () => savePlayer(db as Pool, seasonId, row, biography, true),
      row.id
    );
    manager.countCommitted('latePlayers', 1, row.id);
  }
  for (const proposal of proposals) {
    if (proposal.reason) {
      manager.warn(
        `Lineup for manager ${proposal.user.id} in round ${dbRoundId} retained: ${proposal.reason}.`
      );
      continue;
    }
    if (!proposal.changed) {
      counts.acceptedLineups++;
      continue;
    }
    const applied = await manager.phase(
      'apply',
      () => applyLineupProposal(db as Pool, seasonId, dbRoundId, proposal, replaceSnapshot),
      proposal.user.id
    );
    if (applied === false) {
      counts.conflicts++;
      continue;
    }
    manager.countCommitted('lineupSnapshots', 1, `${dbRoundId}:${proposal.user.id}`);
    counts.changed++;
    counts.insertedCount += proposal.rows.length;
    counts.acceptedLineups++;
    if (proposal.result) counts.persistedResults++;
  }
  return counts;
}

export const run = syncBiwengerLineups;
