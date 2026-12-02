import { readBiwengerRoundGames } from '@/features/provider/server';
import {
  preparePlayerStatMutations,
  type PlayerStatMutations,
} from '../../../db/mutations/player-stats';
import type { DbClient } from '../../../db/mutations/matches';
import type { SyncManager } from '../../manager';
import type { BiwengerRound } from '../../rounds';

export interface FantasyPointsDependencies {
  fetchRoundGames?: typeof readBiwengerRoundGames;
  prepareMutations?: (db: DbClient, seasonId: string) => PlayerStatMutations;
}

export async function syncFantasyPoints(
  manager: SyncManager,
  round: BiwengerRound & { dbId: number },
  dependencies: FantasyPointsDependencies = {}
): Promise<{ reports: number; playerScores: number; missingScores: number }> {
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  if (!manager.context.db) throw new Error('The sync database was not initialized.');
  const games = await manager.phase(
    'retrieve',
    () => (dependencies.fetchRoundGames || readBiwengerRoundGames)(round.id),
    round.id
  );
  const { scores, reports, missingScores } = await manager.phase(
    'prepare',
    () => prepareFantasyPoints(games, round.dbId),
    round.id
  );
  const mutations = (dependencies.prepareMutations || preparePlayerStatMutations)(
    manager.context.db,
    seasonId
  );
  if (scores.length)
    await manager.phase(
      'apply',
      async () => {
        for (const score of scores) {
          await mutations.updateFantasyPoints(score);
          manager.countCommitted('scores');
        }
      },
      round.id
    );
  return { reports, playerScores: scores.length, missingScores };
}

export function prepareFantasyPoints(
  games: Awaited<ReturnType<typeof readBiwengerRoundGames>>,
  roundId: number
) {
  const scores: Array<{ playerId: number; roundId: number; fantasyPoints: number }> = [];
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
        scores.push({ playerId: player.id, roundId: roundId, fantasyPoints: points });
      }
    }
  }
  return { scores, reports, missingScores };
}
