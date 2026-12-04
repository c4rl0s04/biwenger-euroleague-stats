import type { Pool } from 'pg';
import { prepareCatalogue } from './prepare';
import { saveCataloguePlayer } from './apply';
import { readBiwengerRoundGames } from '@/features/provider/server';
import { fetchAllPlayers, fetchPlayerDetails } from '../../../api/biwenger-client';
import { preparePlayerMutations } from '../../../db/mutations/players';
import type { SyncManager } from '../../manager';
import { validateBiwengerRoundSeason } from '../../preflight';
import { getExistingPlayerIdentities } from '../../repositories/sync-queries';
import { relevantRounds } from '../../rounds';
import { parseBiwengerPlayerBiography } from './biography';

const DEFAULT_SLEEP_MS = 600;

export interface BiwengerCatalogDependencies {
  fetchAllPlayers: typeof fetchAllPlayers;
  fetchRoundGames: typeof readBiwengerRoundGames;
  fetchPlayerDetails: typeof fetchPlayerDetails;
  sleep: (ms: number) => Promise<void>;
}

const defaultDependencies: BiwengerCatalogDependencies = {
  fetchAllPlayers,
  fetchRoundGames: readBiwengerRoundGames,
  fetchPlayerDetails,
  sleep: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export { saveCataloguePlayer } from './apply';
export { normalizeBiwengerPlayer, prepareLatePlayer } from './prepare';

export interface BiwengerCatalogSyncResult {
  summary: string;
  status: 'updated' | 'pending';
  counts: {
    teams: number;
    players: number;
    rounds: number;
    newPlayers: number;
  };
  warnings: string[];
}

export async function syncBiwengerCatalog(
  manager: SyncManager,
  overrides?: Partial<BiwengerCatalogDependencies>
): Promise<BiwengerCatalogSyncResult> {
  const deps = { ...defaultDependencies, ...overrides };
  const db = manager.context.db;
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('Canonical sync season was not resolved before catalogue import.');
  if (!db || 'release' in db) throw new Error('Catalogue sync requires a pool.');

  manager.log('Fetching players database');
  const competition = await manager.phase('retrieve', deps.fetchAllPlayers);
  const snapshot = await manager.phase('prepare', () =>
    manager.setBiwengerCompetition(competition)
  );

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

  const { teams, players } = await manager.phase('prepare', () => prepareCatalogue(snapshot));
  const newPlayers = await manager.phase('compare', async () => {
    const identities = await getExistingPlayerIdentities(db);
    return players.filter(({ row }) => !identities.has(row.id));
  });
  const biographies = new Map<
    number,
    NonNullable<ReturnType<typeof parseBiwengerPlayerBiography>>
  >();
  const warnings: string[] = [];
  for (const { row, detailsId } of newPlayers) {
    try {
      const details = await manager.phase(
        'retrieve',
        async () => {
          await deps.sleep(DEFAULT_SLEEP_MS);
          return deps.fetchPlayerDetails(detailsId);
        },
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

  const writer = preparePlayerMutations(db, { seasonId });
  await manager.phase('apply', async () => {
    for (const team of teams) await writer.upsertTeam(team);
    for (const { row } of players) {
      await saveCataloguePlayer(db as Pool, seasonId, row, biographies.get(row.id) ?? null);
      manager.countCommitted('players');
    }
  });
  return {
    status: warnings.length ? 'pending' : 'updated',
    summary: 'Biwenger player and team catalogue synchronized.',
    counts: {
      teams: teams.length,
      players: players.length,
      rounds: snapshot.rounds.length,
      newPlayers: newPlayers.length,
    },
    warnings,
  };
}

export const run = syncBiwengerCatalog;
