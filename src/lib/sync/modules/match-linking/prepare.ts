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

export function mergeRoundGames(batches: BiwengerRoundGame[][]) {
  const games = new Map<number, BiwengerRoundGame>();
  const unidentified: BiwengerRoundGame[] = [];
  for (const game of batches.flat()) {
    if (game.id == null) {
      unidentified.push(game);
      continue;
    }
    const prior = games.get(game.id);
    if (prior && (prior.home?.id !== game.home?.id || prior.away?.id !== game.away?.id))
      throw new Error(`Inconsistent teams for Biwenger game ${game.id}.`);
    if (!prior) games.set(game.id, game);
  }
  return [...Array.from(games.values()), ...unidentified];
}
