import type { Pool } from 'pg';
import type { BiwengerRoundGame } from '@/features/provider/server';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';
import type { MatchMutations } from '../../../db/mutations/matches';
import type { SyncManager } from '../../manager';
import type { BiwengerRound } from '../../rounds';
import {
  getOfficialTeamMappings as defaultGetOfficialTeamMappings,
  type OfficialTeamMappingRecord,
} from '../../repositories/sync-queries';

export interface MatchesDependencies {
  fetchRoundGames?: typeof readBiwengerRoundGames;
  getOfficialTeamMappings?: (seasonId: string, db?: any) => Promise<OfficialTeamMappingRecord[]>;
  prepareMutations?: (
    db: unknown,
    options: { seasonId: string }
  ) => Pick<MatchMutations, 'upsertMatch'>;
  readLinks?: typeof readMatchLinks;
  getSchedule?: (seasonYear: number) => Promise<OfficialScheduleGame[]>;
}

import { applyMatchLinks, applyMatchLinksWith } from './apply';
import { compareMatchLinks, proposeMatchLinks } from './compare';
import { classifyGames } from '@/lib/competition/public';
import { validateRoundTeams } from './prepare';
import { readBiwengerRoundGames, retrieveSchedule, retrieveRoundGames } from './retrieve';
import { readMatchLinks } from '../../repositories/match-links';

export { closestOfficialGame } from '@/lib/competition/public';
export { proposeMatchLinks, roundNumber } from './compare';

/**
 * Biwenger supplies fantasy round/team identities. Official schedules and game codes
 * are resolved from EuroLeague provider / context and persisted directly into matches.
 */
async function planRound(
  manager: SyncManager,
  round: Pick<BiwengerRound, 'id' | 'name'> & { sources?: { id: number }[]; dbId?: number },
  dependencies: MatchesDependencies = {}
) {
  const db = manager.context.db as Pool;
  const seasonId = manager.context.season?.seasonId || manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const dbRoundId = manager.resolveRoundId ? manager.resolveRoundId(round) : round.dbId || round.id;

  const fetchGames = dependencies.fetchRoundGames || readBiwengerRoundGames;
  const getMappings = dependencies.getOfficialTeamMappings || defaultGetOfficialTeamMappings;

  const sources = round.sources ?? [round];
  let batches: BiwengerRoundGame[][];

  let officialGames: OfficialScheduleGame[];
  try {
    [batches, officialGames] = await manager.phase(
      'retrieve',
      () =>
        Promise.all([
          retrieveRoundGames(sources, fetchGames),
          retrieveSchedule(manager.context, seasonId, dependencies.getSchedule),
        ]),
      round.id
    );
  } catch (error) {
    throw new Error('Could not load fantasy and official match inputs.', { cause: error });
  }

  const classified = await manager.phase(
    'prepare',
    () => {
      const result = classifyGames(
        { seasonId, roundId: dbRoundId },
        batches.flatMap((batch, i) => batch.map((game) => ({ ...game, sourceId: sources[i].id })))
      );
      validateRoundTeams(result.games, round.name || dbRoundId);
      return result;
    },
    round.id
  );

  const plan = await manager.phase(
    'compare',
    async () => {
      const mappings = await getMappings(seasonId, db);
      const candidates = proposeMatchLinks(classified.games, officialGames, mappings, {
        id: dbRoundId,
        name: round.name,
      });
      candidates.unresolved.push(...classified.unresolved);
      const gameCodes = candidates.writes.flatMap((row) =>
        row.official_game_code == null ? [] : [row.official_game_code]
      );
      const expected = await (dependencies.readLinks ?? readMatchLinks)(
        db,
        seasonId,
        dbRoundId,
        gameCodes
      );
      return { candidates, expected, gameCodes };
    },
    round.id
  );
  return {
    ...plan,
    db,
    seasonId,
    dbRoundId,
    round,
    officialGames,
    games: classified.games.length + classified.unresolved.length,
  };
}

async function publishRound(
  manager: SyncManager,
  plan: Awaited<ReturnType<typeof planRound>>,
  contested: Set<number>,
  dependencies: MatchesDependencies
) {
  const { seasonId, dbRoundId, round, officialGames, gameCodes, candidates, expected } = plan;
  const db = plan.db;
  const proposal = { ...compareMatchLinks(candidates, expected, contested), gameCodes };
  for (const reason of proposal.unresolved.sort()) manager.warn(reason);
  manager.countProposed('matches', proposal.writes.length);
  const applied = proposal.writes.length
    ? await manager.phase(
        'apply',
        () =>
          dependencies.prepareMutations
            ? applyMatchLinksWith(dependencies.prepareMutations(db, { seasonId }), proposal.writes)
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
    games: plan.games,
    unresolved: proposal.unresolved.length,
  };
}

// Collect all claims for the season before the first round can publish a link.
export async function syncMatchRounds(
  manager: SyncManager,
  rounds: Parameters<typeof planRound>[1][],
  dependencies: MatchesDependencies = {}
) {
  const plans = [];
  for (const round of rounds) plans.push(await planRound(manager, round, dependencies));
  const claims = Map.groupBy(
    plans.flatMap((plan) => plan.gameCodes),
    (code) => code
  );
  const contested = new Set(
    Array.from(claims)
      .filter(([, owners]) => owners.length > 1)
      .map(([code]) => code)
  );
  const results = [];
  for (const plan of plans)
    results.push(await publishRound(manager, plan, contested, dependencies));
  return results;
}

export async function syncBiwengerMatches(
  manager: SyncManager,
  round: Parameters<typeof planRound>[1],
  dependencies: MatchesDependencies = {}
) {
  return (await syncMatchRounds(manager, [round], dependencies))[0];
}
