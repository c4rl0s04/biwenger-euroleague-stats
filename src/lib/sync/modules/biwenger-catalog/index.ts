import type { Pool } from 'pg';
import { parseBiwengerCompetition } from '../../context';
import type { SyncManager } from '../../manager';
import { validateBiwengerRoundSeason } from '../../preflight';
import { readCataloguePlayers, readCatalogueTeams } from '../../repositories/catalogue';
import { relevantRounds } from '../../rounds';
import { saveCataloguePlayer, saveCatalogueTeam } from './apply';
import { parseBiwengerPlayerBiography } from './biography';
import { compareCatalogue } from './compare';
import { prepareCatalogue } from './prepare';
import {
  defaultCatalogDependencies,
  retrieveNewPlayerDetails,
  type BiwengerCatalogDependencies,
} from './retrieve';

export type { BiwengerCatalogDependencies } from './retrieve';
export { saveCataloguePlayer } from './apply';
export { normalizeBiwengerPlayer, prepareLatePlayer } from './prepare';

export interface BiwengerCatalogSyncResult {
  summary: string;
  status: 'updated' | 'unchanged' | 'pending' | 'conflict';
  counts: {
    teams: number;
    players: number;
    rounds: number;
    newPlayers: number;
    changedTeams: number;
    changedPlayers: number;
    conflicts: number;
  };
  warnings: string[];
}

export async function syncBiwengerCatalog(
  manager: SyncManager,
  overrides?: Partial<BiwengerCatalogDependencies>
): Promise<BiwengerCatalogSyncResult> {
  const deps = { ...defaultCatalogDependencies, ...overrides };
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('Canonical sync season was not resolved before catalogue import.');
  if (!db || 'release' in db) throw new Error('Catalogue sync requires a pool.');

  manager.log('Fetching players database');
  const competition = await manager.phase('retrieve', deps.fetchAllPlayers);
  const snapshot = await manager.phase('prepare', () => parseBiwengerCompetition(competition));

  const firstRound = relevantRounds(snapshot.rounds)[0];
  if (!firstRound) throw new Error('Biwenger competition contains no syncable rounds.');
  const firstRoundGames = await manager.phase('retrieve', () =>
    deps.fetchRoundGames(firstRound.id)
  );
  const readiness = await manager.phase('prepare', () =>
    validateBiwengerRoundSeason({ seasonId, games: firstRoundGames })
  );
  manager.log(
    `Biwenger season readiness: ${readiness.datedGames}/${readiness.games} first-round games belong to ${readiness.seasonYear}`
  );

  manager.log(
    `Found ${Object.keys(snapshot.players).length} players. Fetching details and preparing catalogue...`
  );

  manager.useBiwengerCompetition(snapshot);
  const prepared = await manager.phase('prepare', () => prepareCatalogue(snapshot));
  const { teams, players } = prepared;
  const proposal = await manager.phase('compare', async () => {
    const [storedPlayers, storedTeams] = await Promise.all([
      readCataloguePlayers(
        db as Pool,
        seasonId,
        players.map(({ row }) => row.id)
      ),
      readCatalogueTeams(
        db as Pool,
        seasonId,
        teams.map(({ id }) => id)
      ),
    ]);
    return compareCatalogue(prepared, storedPlayers, storedTeams);
  });
  const newPlayers = proposal.playerChanges.filter((change) => !change.expected);
  const biographies = new Map<
    number,
    NonNullable<ReturnType<typeof parseBiwengerPlayerBiography>>
  >();
  const warnings: string[] = [];
  for (const { row, detailsId } of newPlayers) {
    try {
      const details = await manager.phase(
        'retrieve',
        () => retrieveNewPlayerDetails(deps, detailsId),
        row.id
      );
      const biography = await manager.phase(
        'prepare',
        () => parseBiwengerPlayerBiography(details, row.id),
        row.id
      );
      if (biography) biographies.set(row.id, biography);
    } catch {
      warnings.push(`Optional details were unavailable for new Biwenger player ${row.id}.`);
    }
  }

  manager.countProposed('teams', proposal.teamChanges.length);
  manager.countProposed('players', proposal.playerChanges.length);
  let changedTeams = 0;
  let changedPlayers = 0;
  let conflicts = 0;
  for (const { row, expected } of proposal.teamChanges) {
    const saved = await manager.phase(
      'apply',
      () => saveCatalogueTeam(db as Pool, seasonId, row, expected),
      `team:${row.id}`
    );
    if (saved) {
      changedTeams++;
      manager.countCommitted('teams', 1, row.id);
    } else conflicts++;
  }
  for (const { row, expected } of proposal.playerChanges) {
    const saved = await manager.phase(
      'apply',
      () =>
        saveCataloguePlayer(db as Pool, seasonId, row, biographies.get(row.id) ?? null, false, {
          expected,
        }),
      row.id
    );
    if (saved) {
      changedPlayers++;
      manager.countCommitted('players', 1, row.id);
    } else conflicts++;
  }
  return {
    status: conflicts
      ? 'conflict'
      : warnings.length
        ? 'pending'
        : changedTeams || changedPlayers
          ? 'updated'
          : 'unchanged',
    summary: 'Biwenger player and team catalogue synchronized.',
    counts: {
      teams: teams.length,
      players: players.length,
      rounds: snapshot.rounds.length,
      newPlayers: newPlayers.length,
      changedTeams,
      changedPlayers,
      conflicts,
    },
    warnings,
  };
}

export const run = syncBiwengerCatalog;
