import { readBiwengerRoundGames, type BiwengerRoundGame } from '@/features/provider/server';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';
import { prepareMatchMutations, type MatchMutations } from '../../../db/mutations/matches';
import type { SyncExecutionContext } from '../../context';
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
  getSchedule?: (seasonYear: number) => Promise<OfficialScheduleGame[]>;
}

export function roundNumber(name: string): number | null {
  const match = /(?:Jornada|Round)\s+(\d+)/i.exec(name);
  return match ? Number(match[1]) : null;
}

export function closestOfficialGame<
  T extends Pick<OfficialScheduleGame, 'roundNumber' | 'scheduledAt'>,
>(candidates: T[], expectedRound: number | null, biwengerDate: number | null): T | null {
  if (candidates.length === 0) return null;
  const ranked = candidates
    .map((game) => ({
      game,
      roundPenalty: expectedRound != null && game.roundNumber !== expectedRound ? 1 : 0,
      distance:
        biwengerDate && game.scheduledAt
          ? Math.abs(new Date(game.scheduledAt).getTime() - biwengerDate * 1000)
          : Number.MAX_SAFE_INTEGER,
    }))
    .sort(
      (left, right) => left.roundPenalty - right.roundPenalty || left.distance - right.distance
    );
  const [best, next] = ranked;
  if (next && best.roundPenalty === next.roundPenalty && best.distance === next.distance)
    return null;
  return best.game;
}

async function retrieveSchedule(
  context: SyncExecutionContext,
  seasonId: string,
  fetchSchedule?: MatchesDependencies['getSchedule']
) {
  if (context.officialSchedule?.length) return context.officialSchedule;

  const provider = context.euroleague;
  const getSchedule = fetchSchedule ?? provider?.getSchedule?.bind(provider);
  if (!getSchedule) return [];

  const seasonCode = context.season?.euroleagueCode;
  if (!seasonCode) throw new Error(`Season ${seasonId} has no official EuroLeague code binding.`);
  const schedule = await getSchedule(euroleagueSeasonYear(seasonCode, seasonId));
  context.officialSchedule = schedule;
  return schedule;
}

/**
 * Biwenger supplies fantasy round/team identities. Official schedules and game codes
 * are resolved from EuroLeague provider / context and persisted directly into matches.
 */
export async function syncBiwengerMatches(
  manager: SyncManager,
  round: Pick<BiwengerRound, 'id' | 'name'> & { dbId?: number },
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

  let games: BiwengerRoundGame[];
  let mappingResult: OfficialTeamMappingRecord[];
  let officialGames: OfficialScheduleGame[];
  try {
    [games, officialGames] = await manager.phase(
      'retrieve',
      () =>
        Promise.all([
          fetchGames(round.id),
          retrieveSchedule(manager.context, seasonId, dependencies.getSchedule),
        ]),
      round.id
    );
    mappingResult = await manager.phase('compare', () => getMappings(seasonId, db), round.id);
  } catch (error) {
    throw new Error('Could not load fantasy and official match inputs.', { cause: error });
  }

  await manager.phase(
    'prepare',
    () => validateRoundTeams(games, round.name || dbRoundId),
    round.id
  );

  const proposal = await manager.phase(
    'compare',
    () =>
      proposeMatchLinks(games, officialGames, mappingResult, { id: dbRoundId, name: round.name }),
    round.id
  );
  for (const reason of proposal.unresolved) manager.warn(reason);
  if (proposal.writes.length)
    await manager.phase(
      'apply',
      async () => {
        for (const row of proposal.writes) {
          await mutations.upsertMatch(row);
          manager.countCommitted('matches');
        }
      },
      round.id
    );
  manager.log(
    `Linked ${proposal.writes.length} fantasy matches to official games (${proposal.unresolved.length} unresolved)`
  );
  return {
    synced: proposal.writes.length,
    games: games.length,
    unresolved: proposal.unresolved.length,
  };
}

function validateRoundTeams(games: BiwengerRoundGame[], round: string | number) {
  const seen = new Set<number>();
  for (const game of games) {
    for (const id of [game.home?.id, game.away?.id]) {
      if (id == null) continue;
      if (seen.has(id))
        throw new Error(
          `Invariant violation: Team ${id} appears in multiple matches for round ${round}.`
        );
      seen.add(id);
    }
  }
}

export function proposeMatchLinks(
  games: BiwengerRoundGame[],
  officialGames: OfficialScheduleGame[],
  mappingResult: OfficialTeamMappingRecord[],
  round: { id: number; name: string }
) {
  const expectedRound = roundNumber(round.name);
  const codeByTeam = new Map<number, string>(
    mappingResult.map((row: any) => [
      row.teamId ?? row.team_id,
      row.providerTeamCode ?? row.provider_team_code,
    ])
  );
  const writes: Parameters<MatchMutations['upsertMatch']>[0][] = [];
  const unresolved: string[] = [];

  for (const game of games) {
    const homeId = game.home?.id;
    const awayId = game.away?.id;
    const homeCode = homeId != null ? codeByTeam.get(homeId) : undefined;
    const awayCode = awayId != null ? codeByTeam.get(awayId) : undefined;
    const candidates = officialGames.filter(
      (item) => item.homeTeamCode === homeCode && item.awayTeamCode === awayCode
    );
    const official = closestOfficialGame(
      candidates,
      expectedRound,
      typeof game.date === 'number' ? game.date : null
    );

    if (!homeId || !awayId || !official) {
      unresolved.push(
        `Official game not linked for Biwenger game ${game.id} (${homeCode || homeId} vs ${awayCode || awayId})`
      );
      continue;
    }

    writes.push({
      round_id: round.id,
      round_name: round.name,
      home_id: homeId,
      away_id: awayId,
      date: official.scheduledAt ? new Date(official.scheduledAt).toISOString() : null,
      status: official.isPlayed ? 'finished' : 'scheduled',
      official_game_code: official.gameCode,
      arena_code: official.arenaCode,
      arena_name: official.arenaName,
      arena_capacity: official.arenaCapacity,
    });
  }
  return { writes, unresolved };
}
