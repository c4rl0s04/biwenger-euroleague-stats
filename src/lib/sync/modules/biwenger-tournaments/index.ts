import type { Pool } from 'pg';
import { inTransaction } from '../../../db/transaction';
import { getBiwengerRunLeague } from '../../../api/biwenger-league-context';
import { fetchRoundsLeague, fetchTournament } from '../../../api/biwenger-client';
import { CONFIG } from '../../../config';
import {
  prepareTournamentMutations,
  type TournamentMutations,
} from '../../../db/mutations/tournaments';
import type { SyncManager } from '../../manager';

export interface TournamentsDependencies {
  fetchRoundsLeague?: (roundId: number) => Promise<any>;
  fetchTournament?: (tournamentId: number) => Promise<any>;
  prepareMutations?: (db: unknown, options: { seasonId: string }) => TournamentMutations;
  leagueId?: number | string;
}

export function computeTournamentStatus(data: any): 'active' | 'finished' {
  if (data.winner) return 'finished';
  if (data.status === 'finished') return 'finished';

  if (data.rounds && Array.isArray(data.rounds)) {
    let allFinished = true;
    let hasMatches = false;

    for (const round of data.rounds) {
      if (round.fixtures) {
        for (const f of round.fixtures) {
          hasMatches = true;
          if (f.status !== 'finished' && !f.home?.score && !f.away?.score) {
            allFinished = false;
            break;
          }
        }
      }
      if (!allFinished) break;
    }

    if (hasMatches && allFinished) {
      return 'finished';
    }
  }

  return (data.status || 'active') as 'active' | 'finished';
}

export async function syncBiwengerTournaments(
  manager: SyncManager,
  dependencies: TournamentsDependencies = {}
) {
  manager.log('Starting tournament sync');
  const seasonId = manager.context.seasonId;
  if (!seasonId) {
    throw new Error('Canonical sync season was not resolved before tournament ingestion.');
  }

  const getRoundDetail = dependencies.fetchRoundsLeague || fetchRoundsLeague;
  const getTournament = dependencies.fetchTournament || fetchTournament;
  const leagueId = Number(dependencies.leagueId || getBiwengerRunLeague() || CONFIG.API.LEAGUE_ID);

  // 1. Discovery: Scan FULL SEASON to find all tournaments (Active & Finished)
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

  // 2. Deep Sync: Process each tournament
  let synchronized = 0;
  for (const tId of Array.from(tournamentIds)) {
    manager.log(`Syncing tournament ID: ${tId}`);
    try {
      const tData = await manager.phase('retrieve', () => getTournament(Number(tId)), tId);
      const data = tData.data;

      const plan = await manager.phase(
        'prepare',
        () => prepareTournament(data, tId, leagueId, Math.floor(Date.now() / 1000)),
        tId
      );
      await manager.phase(
        'apply',
        async () => {
          if (dependencies.prepareMutations) {
            await applyTournament(
              dependencies.prepareMutations(manager.context.db, { seasonId }),
              plan
            );
            return;
          }
          const db = manager.context.db;
          if (!db || 'release' in db) throw new Error('Tournament sync requires a pool.');
          await inTransaction(db as Pool, (client) =>
            applyTournament(prepareTournamentMutations(client, { seasonId }), plan)
          );
        },
        tId
      );
      manager.countCommitted('tournaments');

      manager.log(`Synced ${data.name}`);
      synchronized++;
    } catch (e: any) {
      throw new Error(`Failed to synchronize tournament ${tId}.`, { cause: e });
    }
  }

  return {
    status: 'updated' as const,
    summary: 'Biwenger tournaments synchronized.',
    counts: { tournaments: synchronized },
  };
}

/** Compatibility export */
export const run = syncBiwengerTournaments;

export function prepareTournament(data: any, id: number, leagueId: number, timestamp: number) {
  if (
    Number(data?.id) !== Number(id) ||
    typeof data?.name !== 'string' ||
    !data.name.trim() ||
    !Number.isSafeInteger(leagueId) ||
    leagueId <= 0 ||
    (data.rounds != null && !Array.isArray(data.rounds))
  ) {
    throw new Error(`Invalid Biwenger tournament ${id}.`);
  }
  const phasesList: { type: string; name: string; order: number }[] = [];
  const fixtures: (Omit<Parameters<TournamentMutations['upsertFixture']>[0], 'phase_id'> & {
    phaseType: string;
  })[] = [];
  const standings: Parameters<TournamentMutations['upsertStanding']>[0][] = [];
  const status = computeTournamentStatus(data);

  // Upsert Tournament
  const tournament: Parameters<TournamentMutations['upsertTournament']>[0] = {
    id: data.id,
    league_id: leagueId,
    name: data.name,
    type: data.config?.mode || data.type || 'unknown',
    status,
    data_json: JSON.stringify(data),
    updated_at: timestamp,
  };

  // Process Rounds & Fixtures
  if (data.rounds && Array.isArray(data.rounds)) {
    const foundPhaseTypes = new Set<string>();

    // Explicit phases
    if (data.phases) {
      if (Array.isArray(data.phases)) {
        data.phases.forEach((p: any) => {
          foundPhaseTypes.add(p.type);
          phasesList.push({ type: p.type, name: p.name || p.type, order: 0 });
        });
      } else if (typeof data.phases === 'object') {
        Object.keys(data.phases).forEach((key) => {
          const p = data.phases[key];
          foundPhaseTypes.add(key);
          phasesList.push({ type: key, name: p.name || key, order: 0 });
        });
      }
    }

    // Implicit phases from rounds
    if (data.rounds && Array.isArray(data.rounds)) {
      data.rounds.forEach((r: any) => {
        if (r.type && !foundPhaseTypes.has(r.type)) {
          foundPhaseTypes.add(r.type);
          const name = r.type.charAt(0).toUpperCase() + r.type.slice(1);
          phasesList.push({ type: r.type, name, order: r.index || 0 });
        }
      });
    }

    for (const round of data.rounds) {
      const phaseType = round.type || 'unknown';
      if (!foundPhaseTypes.has(phaseType)) continue;

      const roundName = round.name || (round.round ? round.round.name : `Round ${round.index}`);
      const globalRoundId = round.round ? round.round.id : null;

      if (round.fixtures && Array.isArray(round.fixtures)) {
        for (const fixture of round.fixtures) {
          const homeId = fixture.home?.id ? String(fixture.home.id) : null;
          const awayId = fixture.away?.id ? String(fixture.away.id) : null;

          fixtures.push({
            id: fixture.id,
            tournament_id: data.id,
            phaseType,
            round_name: roundName,
            round_id: globalRoundId,
            group_name: fixture.group || null,
            home_user_id: homeId,
            away_user_id: awayId,
            home_score: fixture.home?.score ?? null,
            away_score: fixture.away?.score ?? null,
            date: fixture.date || null,
            status: fixture.status || 'scheduled',
          });
        }
      }
    }
  }

  // Process Standings
  if (data.phases && typeof data.phases === 'object') {
    const phaseKeys = Object.keys(data.phases);

    for (const pKey of phaseKeys) {
      const phaseObj = data.phases[pKey];

      if (phaseObj && phaseObj.groups && Array.isArray(phaseObj.groups)) {
        for (const group of phaseObj.groups) {
          const groupName = group.name || null;

          if (group.standings && Array.isArray(group.standings)) {
            for (const row of group.standings) {
              const userId = row.team?.id ? String(row.team.id) : null;
              if (!userId) continue;

              standings.push({
                tournament_id: data.id,
                phase_name: pKey,
                group_name: groupName,
                user_id: userId,
                position: row.position,
                points: row.points,
                won: row.won,
                lost: row.lost,
                drawn: row.tied || row.drawn || 0,
                scored: row.scored,
                against: row.against,
              });
            }
          }
        }
      }
    }
  }

  return { tournament, phasesList, fixtures, standings };
}

export async function applyTournament(
  writer: TournamentMutations,
  plan: ReturnType<typeof prepareTournament>
) {
  await writer.upsertTournament(plan.tournament);
  const phaseIds = new Map<string, number>();
  for (const phase of plan.phasesList) {
    const id = await writer.upsertPhase({
      tournament_id: plan.tournament.id,
      name: phase.name,
      type: phase.type,
      order_index: phase.order,
    });
    phaseIds.set(phase.type, id);
  }
  for (const { phaseType, ...fixture } of plan.fixtures) {
    await writer.upsertFixture({ ...fixture, phase_id: phaseIds.get(phaseType)! });
  }
  for (const row of plan.standings) await writer.upsertStanding(row);
}
