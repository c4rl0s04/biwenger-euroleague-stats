import type { Pool } from 'pg';
import {
  prepareTournamentMutations,
  type TournamentMutations,
} from '../../../db/mutations/tournaments';
import { inTransaction } from '../../../db/transaction';
import type { SyncExecutionContext } from '../../context';
import type { prepareTournament } from './prepare';

export type TournamentWriterFactory = (
  db: unknown,
  options: { seasonId: string }
) => TournamentMutations;

export async function applyTournament(
  db: SyncExecutionContext['db'],
  seasonId: string,
  plan: ReturnType<typeof prepareTournament>,
  createWriter?: TournamentWriterFactory
) {
  if (createWriter) {
    await persistTournament(createWriter(db, { seasonId }), plan);
    return;
  }
  if (!db || 'release' in db) throw new Error('Tournament sync requires a pool.');
  await inTransaction(db as Pool, (client) =>
    persistTournament(prepareTournamentMutations(client, { seasonId }), plan)
  );
}

async function persistTournament(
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
