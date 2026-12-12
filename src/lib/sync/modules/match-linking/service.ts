import type { BiwengerRoundGame } from '@/features/provider/server';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';
import { prepareMatchMutations, type MatchMutations } from '../../../db/mutations/matches';
import type { SyncManager } from '../../manager';
import type { BiwengerRound } from '../../rounds';
import {
  getOfficialTeamMappings as defaultGetOfficialTeamMappings,
  type OfficialTeamMappingRecord,
} from '../../repositories/sync-queries';

export interface MatchesDependencies {
  fetchRoundGames?: typeof readBiwengerRoundGames;
  getOfficialTeamMappings?: (seasonId: string, db?: any) => Promise<OfficialTeamMappingRecord[]>;
  prepareMutations?: (db: unknown, options: { seasonId: string }) => MatchMutations;
  readLinks?: typeof readMatchLinks;
  getSchedule?: (seasonYear: number) => Promise<OfficialScheduleGame[]>;
}

import { applyMatchLinks, applyMatchLinksWith } from './apply';
import { compareMatchLinks, proposeMatchLinks } from './compare';
import { mergeRoundGames, validateRoundTeams } from './prepare';
import { readBiwengerRoundGames, retrieveSchedule, retrieveRoundGames } from './retrieve';
import { readMatchLinks } from '../../repositories/match-links';

export { closestOfficialGame, proposeMatchLinks, roundNumber } from './compare';

/**
 * Biwenger supplies fantasy round/team identities. Official schedules and game codes
 * are resolved from EuroLeague provider / context and persisted directly into matches.
 */
export async function syncBiwengerMatches(
  manager: SyncManager,
  round: Pick<BiwengerRound, 'id' | 'name'> & { sources?: { id: number }[]; dbId?: number },
  dependencies: MatchesDependencies = {}
) {
  const db = manager.context.db as any;
  const seasonId = manager.context.season?.seasonId || manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const dbRoundId = manager.resolveRoundId ? manager.resolveRoundId(round) : round.dbId || round.id;

  const mutationsFactory = dependencies.prepareMutations || prepareMatchMutations;
  const mutations = mutationsFactory(db, { seasonId });

  const fetchGames = dependencies.fetchRoundGames || readBiwengerRoundGames;
  const getMappings = dependencies.getOfficialTeamMappings || defaultGetOfficialTeamMappings;

  let batches: BiwengerRoundGame[][];

  let officialGames: OfficialScheduleGame[];
  try {
    [batches, officialGames] = await manager.phase(
      'retrieve',
      () =>
        Promise.all([
          retrieveRoundGames(round.sources ?? [round], fetchGames),
          retrieveSchedule(manager.context, seasonId, dependencies.getSchedule),
        ]),
      round.id
    );
  } catch (error) {
    throw new Error('Could not load fantasy and official match inputs.', { cause: error });
  }

  const games = await manager.phase(
    'prepare',
    () => {
      const games = mergeRoundGames(batches);
      validateRoundTeams(games, round.name || dbRoundId);
      return games;
    },
    round.id
  );

  const proposal = await manager.phase(
    'compare',
    async () => {
      const mappings = await getMappings(seasonId, db);
      const candidates = proposeMatchLinks(games, officialGames, mappings, {
        id: dbRoundId,
        name: round.name,
      });
      const gameCodes = candidates.writes.flatMap((row) =>
        row.official_game_code == null ? [] : [row.official_game_code]
      );
      const expected = await (dependencies.readLinks ?? readMatchLinks)(
        db,
        seasonId,
        dbRoundId,
        gameCodes
      );
      return { ...compareMatchLinks(candidates, expected), gameCodes };
    },
    round.id
  );
  for (const reason of proposal.unresolved) manager.warn(reason);
  manager.countProposed('matches', proposal.writes.length);
  const applied = proposal.writes.length
    ? await manager.phase(
        'apply',
        () =>
          dependencies.prepareMutations
            ? applyMatchLinksWith(mutations, proposal.writes)
            : applyMatchLinks(db, seasonId, dbRoundId, proposal, officialGames),
        round.id
      )
    : true;
  if (applied && proposal.writes.length)
    manager.countCommitted('matches', proposal.writes.length, dbRoundId);
  manager.log(
    `Linked ${applied ? proposal.writes.length : 0} fantasy matches to official games (${proposal.unresolved.length} unresolved)`
  );
  return {
    synced: applied ? proposal.writes.length : 0,
    conflict: !applied,
    games: games.length,
    unresolved: proposal.unresolved.length,
  };
}
