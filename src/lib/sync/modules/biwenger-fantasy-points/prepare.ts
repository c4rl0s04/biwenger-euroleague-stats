import type { readBiwengerRoundGames } from './retrieve';

export interface FantasyScore {
  playerId: number;
  roundId: number;
  fantasyPoints: number;
}

export function prepareFantasyPoints(
  games: Awaited<ReturnType<typeof readBiwengerRoundGames>>,
  roundId: number
) {
  const scores = new Map<number, FantasyScore>();
  const contradictory = new Set<number>();
  let reports = 0;
  let missingScores = 0;
  for (const game of games) {
    for (const side of [game.home, game.away]) {
      for (const { player, points } of Object.values(side?.reports ?? {})) {
        reports++;
        if (points == null) {
          missingScores++;
          continue;
        }
        const previous = scores.get(player.id);
        if (previous && previous.fantasyPoints !== points) contradictory.add(player.id);
        scores.set(player.id, { playerId: player.id, roundId, fantasyPoints: points });
      }
    }
  }
  for (const id of Array.from(contradictory)) scores.delete(id);
  return {
    scores: Array.from(scores.values()),
    reports,
    missingScores,
    contradictory: Array.from(contradictory),
  };
}

export function reconcileScores(
  batches: { priority: number; games: Parameters<typeof prepareFantasyPoints>[0] }[],
  roundId: number
) {
  const scores = new Map<number, FantasyScore>();
  const contradictory = new Set<number>();
  const fallback = new Set<number>();
  let reports = 0;
  let missingScores = 0;
  const groups = Map.groupBy(batches, (b) => b.priority);
  for (const [, group] of Array.from(groups).sort(([a], [b]) => a - b)) {
    // Lower-priority values may seed gaps but cannot roll back a saved correction.
    for (const id of Array.from(scores.keys())) fallback.add(id);
    const candidates = new Map<number, FantasyScore[]>();
    const invalid = new Set<number>();
    for (const batch of group) {
      const result = prepareFantasyPoints(batch.games, roundId);
      reports += result.reports;
      missingScores += result.missingScores;
      for (const id of result.contradictory) invalid.add(id);
      for (const score of result.scores) {
        const values = candidates.get(score.playerId) ?? [];
        values.push(score);
        candidates.set(score.playerId, values);
      }
    }
    for (const id of Array.from(invalid)) contradictory.add(id);
    for (const [id, values] of Array.from(candidates)) {
      const score = values[0];
      if (invalid.has(id) || values.some((value) => value.fantasyPoints !== score.fantasyPoints)) {
        contradictory.add(id);
        continue;
      }
      scores.set(id, score);
      contradictory.delete(id);
      if (values.length === group.length) fallback.delete(id);
      else fallback.add(id);
    }
  }
  return {
    scores: Array.from(scores.values()),
    contradictory: Array.from(contradictory),
    reports,
    missingScores,
    fallback,
  };
}
