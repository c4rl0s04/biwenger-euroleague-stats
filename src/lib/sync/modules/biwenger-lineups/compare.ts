import { isDeepStrictEqual } from 'node:util';
import type { StoredLineupSnapshot } from '../../repositories/lineup-snapshots';
import type { prepareLineups } from './prepare';

export function compareLineups(
  snapshots: ReturnType<typeof prepareLineups>['snapshots'],
  saved: Map<string, StoredLineupSnapshot>,
  unavailablePlayers: Set<number>,
  fallback: ReadonlySet<string>
) {
  return snapshots.map((snapshot) => {
    const expected = saved.get(snapshot.user.id) ?? { rows: [], result: null };
    const unavailable = snapshot.rows.some(({ player_id }) => unavailablePlayers.has(player_id));
    const hasSaved = expected.rows.length > 0 || expected.result != null;
    const partial =
      hasSaved &&
      (fallback.has(snapshot.user.id) ||
        snapshot.partial ||
        snapshot.rows.length < expected.rows.length ||
        (expected.result != null &&
          (!snapshot.result || (expected.result.participated && !snapshot.result.participated))) ||
        (expected.rows.some((row) => row.is_captain) &&
          !snapshot.rows.some((row) => row.is_captain)));
    const result = snapshot.result && {
      ...snapshot.result,
      alineacion: snapshot.result.alineacion ?? expected.result?.alineacion ?? null,
    };
    const rows = [...snapshot.rows].sort((a, b) => a.player_id - b.player_id);
    const changed =
      !isDeepStrictEqual(rows, expected.rows) ||
      (result !== undefined && !isDeepStrictEqual(result, expected.result));
    return {
      ...snapshot,
      result,
      expected,
      changed,
      reason: unavailable ? 'missing_player' : partial ? 'partial_lineup' : undefined,
    };
  });
}

type Prepared = ReturnType<typeof prepareLineups>;

export function reconcileRoundSources(sources: (Prepared & { priority: number })[], final = false) {
  const byManager = Map.groupBy(
    sources.flatMap((source) =>
      source.snapshots.map((snapshot) => ({ snapshot, priority: source.priority }))
    ),
    ({ snapshot }) => snapshot.user.id
  );
  const fallback = new Set<string>();
  const highest = Math.max(...sources.map((source) => source.priority));
  const preferred = sources.filter((source) => source.priority === highest).length;
  const conflicts: string[] = [];
  const snapshots: Prepared['snapshots'] = [];
  for (const [id, versions] of Array.from(byManager)) {
    const usable =
      sources.length === 1
        ? versions
        : versions.filter(
            ({ snapshot, priority }) =>
              !snapshot.partial &&
              (priority <= 0 || snapshot.rows.length > 0) &&
              (!final || snapshot.result !== undefined)
          );
    if (!usable.length) continue;
    const best = Math.max(...usable.map((v) => v.priority));
    const candidates = usable.filter((v) => v.priority === best).map((v) => v.snapshot);
    if (best < highest || candidates.length < preferred) fallback.add(id);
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
  return { snapshots, conflicts, fetchedManagers, fallback };
}
