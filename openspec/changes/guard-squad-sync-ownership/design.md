# Design

## Context

The current ownership query excludes unassigned players. Comparing only owner IDs misses a change away and back. The initial squad step consumes completeOwnershipSeason.

## Goals / Non-Goals

Capture the original season state before retrieval and validate it before replacing ownership or certifying coverage. Defer contradictory evidence that cannot be ordered.

Excluded work — new tables, provider commands, automatic buyer inference, changes to initial squad calculations or wider locking during network calls.

## Decisions

1. Capture season eligibility, source league, active membership and all season player keys, nullable owners and row versions in a consistent short read transaction. Use that membership for retrieval. Close the transaction before network calls. Compare assignment values separately from version checks.
2. Under the existing apply locks, recheck eligibility and the entire original baseline including keys and versions. Perform this check on both changed and unchanged paths. Reject all writes and leave coverage unset on conflict. Never reuse old replies with a refreshed baseline. Test independently using the existing reader.
3. Local versions detect overlap only. For a known contradiction require comparable provider evidence for the same league, season and player. Neither API version nor repeated replies establish recency. Preserve confirmed state and defer publication if evidence is missing. Do not enable conflicting replacements unless the safeguard survives restart. Escalate any required durable storage as a separate proposal.

## Risks / Trade-offs

Reading more rows and unrelated version changes may increase conflicts. Measure baseline size and retry counts. Retry with a new retrieval only. On rollback pause affected replacement rather than replaying a stale snapshot.

## Migration Plan

First reproduce the current behavior against stubbed provider traffic and disposable local data. Verify the scenarios below the affected application boundary and through the real consumer. Keep existing external contracts. Do not change production settings, schedules, credentials or schema.
