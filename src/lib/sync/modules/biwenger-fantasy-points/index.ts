import type { SyncManager } from '../../manager';
import {
  getFantasyPointLiveRounds,
  hasActiveMatchesInWindow,
} from '../../repositories/sync-queries';
import { groupRounds } from '../../rounds';
import { syncFantasyPoints } from './service';
import { readBiwengerRoundGames } from './retrieve';
import { validateBiwengerRoundSeason } from '../../preflight';

export async function run(manager: SyncManager) {
  const seasonId = manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const snapshot = await manager.phase('retrieve', () => manager.getBiwengerCompetition());
  const rounds = groupRounds(snapshot.rounds, (r) => manager.resolveRoundId(r));
  const liveIds =
    manager.mode === 'live'
      ? new Set(
          (await getFantasyPointLiveRounds(seasonId, manager.context.db)).map((round) => round.id)
        )
      : null;
  const selected = [];
  for (const round of rounds) {
    const dbId = round.dbId;
    const eligible = liveIds
      ? liveIds.has(dbId)
      : round.sources.some((s) => s.status === 'active' || s.status === 'finished') ||
        (await hasActiveMatchesInWindow(seasonId, dbId, manager.context.db));
    if (eligible) selected.push({ ...round, dbId });
  }
  const counts = {
    selectedRounds: selected.length,
    rounds: 0,
    reports: 0,
    playerScores: 0,
    missingScores: 0,
    fallbackScores: 0,
    changed: 0,
    conflicts: 0,
    contradictory: 0,
  };
  if (selected.length) {
    // Single-step recovery and live runs do not execute the catalogue's season-readiness guard.
    const firstRound = rounds[0];
    const games = await manager.phase(
      'retrieve',
      () => readBiwengerRoundGames(firstRound.id),
      firstRound.id
    );
    await manager.phase(
      'prepare',
      () => validateBiwengerRoundSeason({ seasonId, games }),
      firstRound.id
    );
    for (const round of selected) {
      const result = await syncFantasyPoints(manager, round, {
        fetchRoundGames: (id) =>
          id === firstRound.id ? Promise.resolve(games) : readBiwengerRoundGames(id),
      });
      counts.rounds++;
      counts.reports += result.reports;
      counts.playerScores += result.playerScores;
      counts.missingScores += result.missingScores;
      counts.fallbackScores += result.fallbackScores;
      counts.changed += result.changed;
      counts.conflicts += Number(result.conflict);
      counts.contradictory += result.contradictory;
      if (round.status === 'finished' && result.playerScores === 0) {
        manager.warn(`Completed round ${round.id} returned no usable fantasy scores.`);
      }
    }
  }
  if (
    manager.mode !== 'live' &&
    !selected.length &&
    rounds.some((round) => round.status === 'finished')
  ) {
    manager.warn('No fantasy rounds selected despite completed competition rounds.');
  }
  return {
    summary: 'Biwenger fantasy-point refresh completed.',
    status: !selected.length
      ? ('no_work' as const)
      : counts.conflicts
        ? ('conflict' as const)
        : counts.missingScores ||
            counts.fallbackScores ||
            counts.contradictory ||
            !counts.playerScores
          ? ('pending' as const)
          : counts.changed
            ? ('updated' as const)
            : ('unchanged' as const),
    counts,
  };
}
