import type { FantasyScore } from './prepare';

export function compareFantasyPoints(
  scores: FantasyScore[],
  stored: ReadonlyMap<number, number | null>
) {
  return scores
    .map((score) => ({ ...score, expected: stored.get(score.playerId) ?? null }))
    .filter((score) => score.fantasyPoints !== score.expected);
}
