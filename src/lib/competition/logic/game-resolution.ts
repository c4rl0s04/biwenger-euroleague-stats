type Observation = {
  sourceId: number;
  id?: number;
  home?: { id?: number | null } | null;
  away?: { id?: number | null } | null;
  date?: number | string | null;
};

export function classifyGames(
  scope: { seasonId: string; roundId: number },
  observations: Observation[]
) {
  const games = [];
  const unresolved: string[] = [];
  const grouped = Map.groupBy(observations, (item) => item.id);
  for (const [id, group] of Array.from(grouped)) {
    if (id == null) {
      for (const item of group)
        unresolved.push(
          `Round ${scope.roundId}: missing fantasy game ID (source ${item.sourceId}).`
        );
      continue;
    }
    const sourceIds = Array.from(new Set(group.map((item) => item.sourceId))).sort((a, b) => a - b);
    const { home, away } = group[0];
    const dates = new Set(group.map((item) => item.date).filter((date) => date != null));
    const reject = (reason: string) =>
      unresolved.push(
        `Round ${scope.roundId}: ${reason} for fantasy game ${id} (sources ${sourceIds.join(', ')}).`
      );
    if (group.some((item) => item.home?.id !== home?.id || item.away?.id !== away?.id)) {
      reject('conflicting teams');
      continue;
    }
    if (dates.size > 1) {
      reject('conflicting dates');
      continue;
    }
    const [date] = Array.from(dates);
    games.push({
      ...scope,
      id,
      sourceIds,
      home: { id: home?.id },
      away: { id: away?.id },
      date: typeof date === 'number' ? date : null,
    });
  }
  return { games: games.sort((a, b) => a.id - b.id), unresolved: unresolved.sort() };
}

type Candidate = { roundNumber: number | null; scheduledAt: Date | null };

export function closestOfficialGame<T extends Candidate>(
  candidates: T[],
  expectedRound: number | null,
  kickoff: number | null
): T | null {
  const preferred =
    expectedRound == null ? [] : candidates.filter((game) => game.roundNumber === expectedRound);
  const pool = preferred.length ? preferred : candidates;
  if (pool.length <= 1) return pool[0] ?? null;
  if (!kickoff) return null;
  let best: T | null = null;
  let distance = Infinity;
  for (const game of pool) {
    if (!game.scheduledAt) return null;
    const delta = Math.abs(new Date(game.scheduledAt).getTime() - kickoff * 1000);
    if (!Number.isFinite(delta)) return null;
    if (delta < distance) {
      best = game;
      distance = delta;
    } else if (delta === distance) best = null;
  }
  return best;
}

export function resolveOfficialGame<
  T extends Candidate & { homeTeamCode: string | null; awayTeamCode: string | null },
>(
  schedule: T[],
  homeCode: string | undefined,
  awayCode: string | undefined,
  expectedRound: number | null,
  kickoff: number | null
) {
  if (!homeCode || !awayCode) return { reason: 'Missing team mapping' } as const;
  const candidates = schedule.filter(
    (game) => game.homeTeamCode === homeCode && game.awayTeamCode === awayCode
  );
  if (!candidates.length) return { reason: 'No official candidate' } as const;
  const official = closestOfficialGame(candidates, expectedRound, kickoff);
  return official ? { official } : { reason: 'Ambiguous official candidates' };
}
