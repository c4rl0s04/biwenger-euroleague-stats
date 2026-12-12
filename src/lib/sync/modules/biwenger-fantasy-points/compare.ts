import type { FantasyScore } from './prepare';

export function compareFantasyPoints(
  scores: FantasyScore[],
  stored: ReadonlyMap<number, number | null>,
  fallback: ReadonlySet<number> = new Set()
) {
  return scores
    .map((score) => ({ ...score, expected: stored.get(score.playerId) ?? null }))
    .filter(
      (score) =>
        score.fantasyPoints !== score.expected &&
        (score.expected === null || !fallback.has(score.playerId))
    );
}
