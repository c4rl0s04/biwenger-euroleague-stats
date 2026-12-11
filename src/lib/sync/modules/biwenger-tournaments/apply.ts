import type { Pool } from 'pg';
import {
  prepareTournamentMutations,
  type TournamentMutations,
} from '../../../db/mutations/tournaments';
import { inTransaction } from '../../../db/transaction';
import type { SyncExecutionContext } from '../../context';
import { readTournament } from '../../repositories/tournaments';
import type { compareTournament } from './compare';

export type TournamentWriterFactory = (
  db: unknown,
  options: { seasonId: string }
) => TournamentMutations;

export async function applyTournament(
  db: SyncExecutionContext['db'],
  seasonId: string,
  plan: ReturnType<typeof compareTournament>,
  createWriter?: TournamentWriterFactory
) {
  if (createWriter) {
    await persistTournament(createWriter(db, { seasonId }), plan);
    return true;
  }
  if (!db || 'release' in db) throw new Error('Tournament sync requires a pool.');
  return inTransaction(db as Pool, async (client) => {
    await client.query(
      'LOCK TABLE tournaments, tournament_phases, tournament_fixtures, tournament_standings IN SHARE ROW EXCLUSIVE MODE'
    );
    const current = await readTournament(client, seasonId, plan.id);
    if (JSON.stringify(current) !== JSON.stringify(plan.expected)) return false;
    await persistTournament(prepareTournamentMutations(client, { seasonId }), plan);
    return true;
  });
}

async function persistTournament(
  writer: TournamentMutations,
  plan: ReturnType<typeof compareTournament>
) {
  if (plan.tournament) await writer.upsertTournament(plan.tournament);
  const phaseIds = new Map(plan.activePhaseIds);
  for (const phase of plan.phases) {
    const id = await writer.upsertPhase({
      tournament_id: plan.id,
      ...(phase.id === undefined ? {} : { id: phase.id }),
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
