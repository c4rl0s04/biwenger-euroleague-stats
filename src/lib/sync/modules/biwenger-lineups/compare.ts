import { isDeepStrictEqual } from 'node:util';
import type { StoredLineupSnapshot } from '../../repositories/lineup-snapshots';
import type { prepareLineups } from './prepare';

export function compareLineups(
  snapshots: ReturnType<typeof prepareLineups>['snapshots'],
  saved: Map<string, StoredLineupSnapshot>,
  unavailablePlayers: Set<number>
) {
  return snapshots.map((snapshot) => {
    const expected = saved.get(snapshot.user.id) ?? { rows: [], result: null };
    const unavailable = snapshot.rows.some(({ player_id }) => unavailablePlayers.has(player_id));
    const partial = snapshot.partial && snapshot.rows.length < expected.rows.length;
    const rows = [...snapshot.rows].sort((a, b) => a.player_id - b.player_id);
    const changed =
      !isDeepStrictEqual(rows, expected.rows) ||
      (snapshot.result !== undefined && !isDeepStrictEqual(snapshot.result, expected.result));
    return {
      ...snapshot,
      expected,
      changed,
      reason: unavailable ? 'missing_player' : partial ? 'partial_lineup' : undefined,
    };
  });
}

type Prepared = ReturnType<typeof prepareLineups>;

export function reconcileRoundSources(sources: Prepared[]) {
  const byManager = Map.groupBy(
    sources.flatMap((source) => source.snapshots),
    (snapshot) => snapshot.user.id
  );
  const conflicts: string[] = [];
  const snapshots: Prepared['snapshots'] = [];
  for (const [id, candidates] of Array.from(byManager)) {
    const first = candidates[0];
    if (
      candidates.some(
        (other) =>
          !isDeepStrictEqual(first.rows, other.rows) ||
          !isDeepStrictEqual(first.result, other.result) ||
          first.partial !== other.partial
      )
    ) {
      conflicts.push(id);
    } else snapshots.push(first);
  }
  const fetchedManagers = new Set(sources.flatMap((source) => source.managerIds)).size;
  return { snapshots, conflicts, fetchedManagers };
}
