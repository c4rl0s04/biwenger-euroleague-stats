import type { Pool } from 'pg';
import { getBiwengerRunLeague } from '../../../api/biwenger-league-context';
import { fetchRoundsLeague, fetchTournament } from './retrieve';
import { CONFIG } from '../../../config';
import type { SyncManager, SyncStepResult } from '../../manager';
import { applyTournament, type TournamentWriterFactory } from './apply';
import { prepareTournament } from './prepare';
import { compareTournament } from './compare';
import { readTournament } from '../../repositories/tournaments';

interface TournamentsDependencies {
  fetchRoundsLeague?: (roundId: number) => Promise<any>;
  fetchTournament?: (tournamentId: number) => Promise<any>;
  prepareMutations?: TournamentWriterFactory;
  leagueId?: number | string;
  readState?: typeof readTournament;
}

export async function run(
  manager: SyncManager,
  dependencies: TournamentsDependencies = {}
): Promise<SyncStepResult & { counts: Record<string, number> }> {
  manager.log('Starting tournament sync');
  const seasonId = manager.context.seasonId;
  if (!seasonId) {
    throw new Error('Canonical sync season was not resolved before tournament ingestion.');
  }

  const getRoundDetail = dependencies.fetchRoundsLeague || fetchRoundsLeague;
  const getTournament = dependencies.fetchTournament || fetchTournament;
  const leagueId = Number(dependencies.leagueId || getBiwengerRunLeague() || CONFIG.API.LEAGUE_ID);

  manager.log('Discovering tournaments from full season schedule');
  const tournamentIds = new Set<number>();

  const snapshot = await manager.getBiwengerCompetition();
  const allRounds = snapshot.rounds;

  if (allRounds.length === 0) {
    throw new Error('Biwenger competition contains no rounds for tournament discovery.');
  }
  manager.log(`Scanning ${allRounds.length} rounds for tournament fixtures`);

  for (const round of allRounds) {
    const roundDetail = await manager.phase('retrieve', () => getRoundDetail(round.id), round.id);
    if (roundDetail?.data?.fixtures) {
      for (const fixture of roundDetail.data.fixtures) {
        if (fixture.tournament && fixture.tournament.id) {
          const tId = fixture.tournament.id;
          if (!tournamentIds.has(tId)) {
            tournamentIds.add(tId);
            manager.log(
              `Discovered "${fixture.tournament.name}" (ID: ${tId}) in Round ${round.name}`
            );
          }
        }
      }
    }
  }

  if (tournamentIds.size === 0) {
    manager.log('No tournaments found in any round');
    return {
      status: 'no_work' as const,
      summary: 'No Biwenger tournaments were present in the season.',
      counts: { tournaments: 0 },
    };
  }

  manager.log(
    `Found ${tournamentIds.size} tournament(s): [${Array.from(tournamentIds).join(', ')}]`
  );

  let synchronized = 0;
  let pending = 0;
  let conflicts = 0;
  for (const tId of Array.from(tournamentIds)) {
    manager.log(`Syncing tournament ID: ${tId}`);
    try {
      const tData = await manager.phase('retrieve', () => getTournament(Number(tId)), tId);

      const prepared = await manager.phase(
        'prepare',
        () => prepareTournament(tData.data, tId, leagueId, Math.floor(Date.now() / 1000)),
        tId
      );
      const plan = await manager.phase(
        'compare',
        async () => {
          if (!manager.context.db) throw new Error('Tournament sync requires a database.');
          const state = await (dependencies.readState ?? readTournament)(
            manager.context.db as Pool,
            seasonId,
            tId
          );
          return compareTournament(prepared, state);
        },
        tId
      );
      if (plan.issue) {
        manager.warn(`Tournament ${tId}: ${plan.issue}`);
        if (plan.fixtureConflict) conflicts++;
        else pending++;
        continue;
      }
      if (
        !plan.tournament &&
        !plan.phases.length &&
        !plan.fixtures.length &&
        !plan.standings.length
      ) {
        continue;
      }
      manager.countProposed('tournaments', 1);
      const applied = await manager.phase(
        'apply',
        () => applyTournament(manager.context.db, seasonId, plan, dependencies.prepareMutations),
        tId
      );
      if (!applied) {
        conflicts++;
        continue;
      }
      manager.countCommitted('tournaments', 1, tId);

      manager.log(`Synced ${prepared.tournament.name}`);
      synchronized++;
    } catch (e) {
      throw new Error(`Failed to synchronize tournament ${tId}.`, { cause: e });
    }
  }

  return {
    status: conflicts
      ? ('conflict' as const)
      : pending
        ? ('pending' as const)
        : synchronized
          ? ('updated' as const)
          : ('unchanged' as const),
    reason: conflicts ? 'Conflicting tournament inputs or saved state' : undefined,
    summary: 'Biwenger tournaments synchronized.',
    counts: { tournaments: synchronized, pending, conflicts },
  };
}
