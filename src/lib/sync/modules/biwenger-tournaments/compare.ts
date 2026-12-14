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

  // Storage is scoped by season and tournament. Phase is part of the value.
  const received = new Map<number, PreparedTournament['fixtures'][number]>();
  let fixtureConflict = prepared.invalidFixtureId;
  if (fixtureConflict) issue = 'Invalid Biwenger tournament fixture identity';
  for (const row of prepared.fixtures) {
    const previous = received.get(row.id);
    if (previous && !sameFields(row, previous)) {
      fixtureConflict = true;
      issue = `Contradictory Biwenger tournament fixture ${row.id}`;
      break;
    }
    received.set(row.id, row);
  }
  prepared = { ...prepared, fixtures: Array.from(received.values()) };

  return {
    id: tournament.id,
    expected: stored,
    issue,
    fixtureConflict,
    tournament: sameFields(tournament, stored.tournament)
      ? null
      : { ...tournament, updated_at: updatedAt },
    activePhaseIds,
    phases: phaseWrites,
    fixtures: prepared.fixtures
      .filter((row) => {
        const previous = fixtures.get(row.id);
        if (!previous || previous.home_score == null || previous.away_score == null) return true;
        // A missing participant cannot establish that a completed result has changed.
        return !(
          (previous.home_user_id != null && row.home_user_id == null) ||
          (previous.away_user_id != null && row.away_user_id == null)
        );
      })
      .map((row) => {
        const previous = fixtures.get(row.id);
        if (
          previous &&
          previous.phase_id === activePhaseIds.get(row.phaseType) &&
          previous.home_user_id === row.home_user_id &&
          previous.away_user_id === row.away_user_id &&
          previous.home_score != null &&
          previous.away_score != null &&
          (row.home_score == null || row.away_score == null)
        ) {
          return { ...row, home_score: previous.home_score, away_score: previous.away_score };
        }
        return row;
      })
      .filter(({ phaseType, ...fixture }) => {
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
