import type { BiwengerRoundGame } from '@/features/provider/server';

export function validateRoundTeams(games: BiwengerRoundGame[], round: string | number) {
  const seen = new Set<number>();
  for (const game of games) {
    for (const id of [game.home?.id, game.away?.id]) {
      if (id == null) continue;
      if (seen.has(id))
        throw new Error(
          `Invariant violation: Team ${id} appears in multiple matches for round ${round}.`
        );
      seen.add(id);
    }
  }
}
