import type { UpsertStandingParams } from '../../../db/mutations/tournaments';
import type { TournamentSnapshot } from '../../repositories/tournaments';
import type { prepareTournament } from './prepare';

type PreparedTournament = ReturnType<typeof prepareTournament>;

function sameFields<T extends object>(incoming: T, stored: T | undefined | null) {
  return (
    stored != null &&
    (Object.keys(incoming) as (keyof T)[]).every(
      (field) => (incoming[field] ?? null) === (stored[field] ?? null)
    )
  );
}

function standingKey(row: UpsertStandingParams) {
  return JSON.stringify([row.phase_name, row.group_name, row.user_id]);
}

export function compareTournament(prepared: PreparedTournament, stored: TournamentSnapshot) {
  const { updated_at: updatedAt, ...tournament } = prepared.tournament;
  const phases = new Map(stored.phases.map((phase) => [phase.type, phase]));
  const standingByKey = new Map(stored.standings.map((row) => [standingKey(row), row]));
  const fixtures = new Map(stored.fixtures.map((row) => [row.id, row]));
  const occupiedOrders = new Set(stored.phases.map((phase) => phase.order_index));
  const activePhaseIds = new Map<string, number>();
  let nextOrder = 0;
  let issue: string | undefined;
  if (phases.size !== stored.phases.length) issue = 'Duplicate stored tournament phase types';
  if (standingByKey.size !== stored.standings.length)
    issue = 'Duplicate stored tournament standings';

  const phaseWrites = prepared.phasesList.flatMap((phase) => {
    const current = phases.get(phase.type);
    if (current) activePhaseIds.set(phase.type, current.id);
    if (current?.name === phase.name && current.order_index != null) return [];
    while (occupiedOrders.has(nextOrder)) nextOrder++;
    const order = current?.order_index ?? nextOrder++;
    return [{ ...phase, order, id: current?.id }];
  });

  const receivedStandings = new Map<string, UpsertStandingParams>();
  for (const row of prepared.standings) {
    const key = standingKey(row);
    const previous = receivedStandings.get(key);
    if (previous && !sameFields(row, previous))
      issue = 'Contradictory Biwenger tournament standings';
    receivedStandings.set(key, row);
  }

  return {
    id: tournament.id,
    expected: stored,
    issue,
    tournament: sameFields(tournament, stored.tournament)
      ? null
      : { ...tournament, updated_at: updatedAt },
    activePhaseIds,
    phases: phaseWrites,
    fixtures: prepared.fixtures.filter(({ phaseType, ...fixture }) => {
      const phaseId = activePhaseIds.get(phaseType);
      return (
        phaseId === undefined ||
        !sameFields({ ...fixture, phase_id: phaseId }, fixtures.get(fixture.id))
      );
    }),
    standings: Array.from(receivedStandings).flatMap(([key, row]) =>
      sameFields(row, standingByKey.get(key)) ? [] : [row]
    ),
  };
}
