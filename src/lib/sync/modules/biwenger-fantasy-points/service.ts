import type { Pool } from 'pg';
import { readFantasyPoints } from '../../repositories/fantasy-points';
import { applyFantasyScores } from './apply';
import { compareFantasyPoints } from './compare';
import { reconcileScores } from './prepare';
import { readBiwengerRoundGames } from './retrieve';
import { type PlayerStatMutations } from '../../../db/mutations/player-stats';
import type { DbClient } from '../../../db/mutations/matches';
import type { SyncManager } from '../../manager';
import { sourcePriority, type RoundSource, type BiwengerRound } from '../../rounds';

export interface FantasyPointsDependencies {
  fetchRoundGames?: typeof readBiwengerRoundGames;
  readStored?: typeof readFantasyPoints;
  prepareMutations?: (db: DbClient, seasonId: string) => PlayerStatMutations;
}

export async function syncFantasyPoints(
  manager: SyncManager,
  round: BiwengerRound & { dbId: number; sources?: RoundSource[] },
  dependencies: FantasyPointsDependencies = {}
): Promise<{
  reports: number;
  playerScores: number;
  missingScores: number;
  fallbackScores: number;
  changed: number;
  conflict: boolean;
  contradictory: number;
}> {
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  if (!manager.context.db) throw new Error('The sync database was not initialized.');
  const batches: { priority: number; games: Awaited<ReturnType<typeof readBiwengerRoundGames>> }[] =
    [];
  for (const source of round.sources ?? [{ id: round.id, postponed: false }]) {
    const priority = sourcePriority(source);
    if (priority < 0) continue;
    const games = await manager.phase(
      'retrieve',
      () => (dependencies.fetchRoundGames || readBiwengerRoundGames)(source.id),
      source.id
    );
    batches.push({ priority, games });
  }
  const { scores, reports, missingScores, contradictory, fallback } = await manager.phase(
    'prepare',
    () => reconcileScores(batches, round.dbId),
    round.id
  );
  const db = manager.context.db as Pool;
  const changes = scores.length
    ? await manager.phase(
        'compare',
        async () =>
          compareFantasyPoints(
            scores,
            await (dependencies.readStored ?? readFantasyPoints)(
              db,
              seasonId,
              round.dbId,
              scores.map((score) => score.playerId)
            ),
            fallback
          ),
        round.id
      )
    : [];
  if (contradictory.length) {
    manager.warn(
      `Round ${round.dbId}: contradictory Biwenger scores for player IDs ${contradictory.join(', ')}.`
    );
  }
  manager.countProposed('scores', changes.length);
  let applied = false;
  if (changes.length) {
    applied = await manager.phase(
      'apply',
      async () => {
        if (!dependencies.prepareMutations)
          return applyFantasyScores(db, seasonId, round.dbId, changes);
        const mutations = dependencies.prepareMutations(db, seasonId);
        for (const { playerId, roundId, fantasyPoints } of changes) {
          await mutations.updateFantasyPoints({ playerId, roundId, fantasyPoints });
        }
        return true;
      },
      round.id
    );
    if (applied) manager.countCommitted('scores', changes.length, round.dbId);
  }
  return {
    reports,
    playerScores: scores.length,
    missingScores,
    fallbackScores: fallback.size,
    changed: applied ? changes.length : 0,
    conflict: changes.length > 0 && !applied,
    contradictory: contradictory.length,
  };
}
