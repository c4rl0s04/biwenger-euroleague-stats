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
