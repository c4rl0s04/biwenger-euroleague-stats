import type { SyncManager } from '../../manager';
import {
  getRoundManagerResultCoverage,
  getRoundScheduleState,
} from '../../repositories/sync-queries';
import { groupRounds, sourcePriority } from '../../rounds';
import { deriveRoundLifecycle } from '../../../competition/public';
import * as lineups from './service';

export async function run(manager: SyncManager) {
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const groups = groupRounds((await manager.getBiwengerCompetition()).rounds, (r) =>
    manager.resolveRoundId(r)
  );
  const finishedRounds = new Set<number>();
  const counts = {
    rounds: 0,
    lineups: 0,
    fetchedManagers: 0,
    acceptedLineups: 0,
    persistedResults: 0,
    skippedSnapshots: 0,
    skippedRounds: 0,
    emptyRounds: 0,
    incompleteRounds: 0,
    missingResults: 0,
    missingLineups: 0,
    unverifiedRounds: 0,
    failedRounds: 0,
    conflicts: 0,
    changed: 0,
  };
  const now = new Date();

  if (manager.forceRound && !groups.some((r) => r.dbId === manager.forceRound))
    throw new Error('Requested canonical round is not in the provider calendar.');
  for (const round of groups) {
    const { dbId, sources } = round;
    const eligible = sources.filter((s) => sourcePriority(s) >= 0);
    if (!eligible.length) continue;
    const sourceIds = eligible.map((s) => s.id);
    const allFinished = sources.every((source) => source.status === 'finished');
    if (manager.forceRound && dbId !== manager.forceRound) continue;
    const row = await getRoundScheduleState(seasonId, dbId, false, manager.context.db);
    const lifecycle = deriveRoundLifecycle(
      {
        firstMatchDate: row.firstMatchDate,
        matchCount: row.matchCount,
        finishedMatches: row.allFinished ? row.matchCount : row.finishedMatches || 0,
        hasLiveMatch: row.hasLiveMatch,
      },
      now
    );
    const effective = row.matchCount
      ? lifecycle
      : allFinished
        ? 'finished'
        : sources.some((source) => source.status === 'active')
          ? 'live'
          : 'upcoming';
    const isFinal = effective === 'finished' && allFinished;
    if (isFinal) finishedRounds.add(dbId);
    const oldFinished =
      effective === 'finished' &&
      row.lastMatchDate &&
      now.getTime() - row.lastMatchDate.getTime() >= 86400000;
    if (
      effective === 'upcoming' ||
      (oldFinished && manager.mode !== 'bootstrap' && !manager.forceRound)
    ) {
      counts.skippedRounds++;
      const reason = effective === 'upcoming' ? 'upcoming' : 'outside_refresh_window';
      manager.log(`Lineup round ${dbId}: skipped (${reason}).`);
      continue;
    }
    manager.log(
      `Lineup round ${dbId}: ${effective}; sources ${sources.map((source) => source.id + '=' + source.status).join(',')}.`
    );
    // Live snapshots are useful before manager results are final; never finalize them from schedule alone.
    try {
      const result = await lineups.run(manager, {
        ...round,
        sourceIds,
        priorities: eligible.map(sourcePriority),
        status: isFinal ? 'finished' : 'active',
      });
      counts.rounds++;
      counts.lineups += result.insertedCount;
      counts.fetchedManagers += result.fetchedManagers;
      counts.acceptedLineups += result.acceptedLineups;
      counts.persistedResults += result.persistedResults;
      counts.conflicts += result.conflicts ?? 0;
      counts.changed += result.changed ?? 0;
      counts.skippedSnapshots += result.fetchedManagers - result.acceptedLineups;
      if (result.fetchedManagers === 0) {
        counts.emptyRounds++;
        manager.log(`Lineup round ${dbId}: provider returned empty standings.`);
      }
    } catch (error) {
      counts.failedRounds++;
      manager.log(
        `Lineup round ${dbId}: failed. Counts from completed rounds: ${JSON.stringify(counts)}`
      );
      throw error;
    }
  }

  const coverage = await getRoundManagerResultCoverage(
    seasonId,
    Array.from(finishedRounds),
    manager.context.db
  );
  for (const { roundId, expected, missing, missingLineups } of coverage) {
    finishedRounds.delete(roundId);
    if (missing === 0 && missingLineups === 0) continue;
    counts.incompleteRounds++;
    counts.missingResults += missing;
    counts.missingLineups += missingLineups;
    if (missing > 0) {
      manager.warn(
        `Lineup round ${roundId}: incomplete final results (${missing}/${expected} managers missing).`
      );
    }
    if (missingLineups > 0) {
      manager.warn(
        `Lineup round ${roundId}: ${missingLineups} participating managers lack saved lineups.`
      );
    }
  }
  for (const roundId of Array.from(finishedRounds)) {
    counts.incompleteRounds++;
    counts.unverifiedRounds++;
    manager.warn(
      `Lineup round ${roundId}: no saved lineups or final results; coverage unverified.`
    );
  }

  return {
    status: counts.conflicts
      ? ('conflict' as const)
      : counts.incompleteRounds || counts.skippedSnapshots || counts.emptyRounds
        ? ('pending' as const)
        : !counts.rounds
          ? ('no_work' as const)
          : counts.changed
            ? ('updated' as const)
            : ('unchanged' as const),
    summary: 'Biwenger lineups and manager round results synchronized.',
    counts,
  };
}
