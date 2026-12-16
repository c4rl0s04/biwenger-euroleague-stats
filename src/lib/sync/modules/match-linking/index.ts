import { syncMatchRounds } from './service';
import type { SyncManager } from '../../manager';
import { getRoundScheduleState } from '../../repositories/sync-queries';
import { groupRounds } from '../../rounds';

/** Links Biwenger round/team identities to the authoritative official calendar. */
export async function run(manager: SyncManager) {
  manager.log('Linking fantasy matches to official calendar');
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const snapshot = await manager.getBiwengerCompetition();
  const rounds = groupRounds(snapshot.rounds, (r) => manager.resolveRoundId(r));
  const eligible = [];
  let linkedMatches = 0;
  let unresolved = 0;
  let conflicts = 0;
  for (const roundToSync of rounds) {
    // Routine runs skip completed rounds once their last match is no longer recent.
    if (manager.mode === 'routine') {
      const roundId = roundToSync.dbId;

      // Check local DB for this round's matches
      try {
        const row = await getRoundScheduleState(seasonId, roundId, false, manager.context.db);
        if (row && row.matchCount > 0) {
          const now = new Date();
          const lastMatchTime = row.lastMatchDate ? row.lastMatchDate.getTime() : 0;
          const isRecent = now.getTime() - lastMatchTime < 24 * 60 * 60 * 1000;

          if (row.allFinished && !isRecent) {
            continue;
          }
        }
      } catch (err: any) {
        (manager.warn || manager.log).call(
          manager,
          `Could not optimize round ${roundId}: ${err.message}`
        );
      }
    }

    manager.log(`Linking ${roundToSync.name}`);

    eligible.push(roundToSync);
  }
  for (const result of await syncMatchRounds(manager, eligible)) {
    linkedMatches += result.synced;
    unresolved += result.unresolved;
    conflicts += Number(result.conflict);
  }

  return {
    summary: 'Biwenger rounds linked to the official calendar.',
    status: !eligible.length
      ? ('no_work' as const)
      : conflicts
        ? ('conflict' as const)
        : unresolved
          ? ('pending' as const)
          : linkedMatches
            ? ('updated' as const)
            : ('unchanged' as const),
    counts: { rounds: eligible.length, matches: linkedMatches, unresolved, conflicts },
  };
}
