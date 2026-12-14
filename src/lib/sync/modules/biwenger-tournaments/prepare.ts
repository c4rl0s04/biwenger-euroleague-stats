import type {
  UpsertFixtureParams,
  UpsertStandingParams,
  UpsertTournamentParams,
} from '../../../db/mutations/tournaments';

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
  let invalidFixtureId = false;
  const fixtures: (Omit<UpsertFixtureParams, 'phase_id'> & {
    phaseType: string;
  })[] = [];
  const standings: UpsertStandingParams[] = [];
  const status = computeTournamentStatus(data);

  const tournament: UpsertTournamentParams = {
    id: data.id,
    league_id: leagueId,
    name: data.name,
    type: data.config?.mode || data.type || 'unknown',
    status,
    data_json: JSON.stringify(data),
    updated_at: timestamp,
  };

  const explicitPhases = Array.isArray(data.phases)
    ? data.phases.map((phase: any) => [phase.type, phase] as const)
    : Object.entries(data.phases ?? {});
  const foundPhaseTypes = new Set<string>();
  for (const [type, phase] of explicitPhases) {
    if (typeof type !== 'string' || !type || !phase || foundPhaseTypes.has(type)) {
      throw new Error(`Invalid or duplicate Biwenger tournament ${id} phase: ${type}.`);
    }
    foundPhaseTypes.add(type);
    phasesList.push({ type, name: phase.name || type, order: phasesList.length });
  }

  if (Array.isArray(data.rounds)) {
    for (const round of data.rounds) {
      if (!round.type || foundPhaseTypes.has(round.type)) continue;
      foundPhaseTypes.add(round.type);
      const name = round.type.charAt(0).toUpperCase() + round.type.slice(1);
      phasesList.push({ type: round.type, name, order: phasesList.length });
    }

    for (const round of data.rounds) {
      const phaseType = round.type || 'unknown';
      if (!foundPhaseTypes.has(phaseType)) continue;

      const roundName = round.name || (round.round ? round.round.name : `Round ${round.index}`);
      const globalRoundId = round.round ? round.round.id : null;

      if (round.fixtures && Array.isArray(round.fixtures)) {
        for (const fixture of round.fixtures) {
          const rawId: unknown = fixture?.id;
          const id = typeof rawId === 'string' && /^[0-9]+$/.test(rawId) ? Number(rawId) : rawId;
          if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || id > 2147483647) {
            invalidFixtureId = true;
            continue;
          }
          const homeId = fixture.home?.id ? String(fixture.home.id) : null;
          const awayId = fixture.away?.id ? String(fixture.away.id) : null;

          fixtures.push({
            id,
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

  {
    for (const [pKey, phaseObj] of explicitPhases) {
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

  return { tournament, phasesList, fixtures, invalidFixtureId, standings };
}
