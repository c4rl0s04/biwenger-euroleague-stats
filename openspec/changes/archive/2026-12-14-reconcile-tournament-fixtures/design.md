# Design

## Context

Repeated fixture IDs can produce competing updates against one saved baseline and alternate results on replay. See the [sync audit](../../../../docs/audits/2026-12-sync-reliability.md).

## Goals / Non-Goals

Resolve fixture identity before comparison and reject contradictory candidates atomically. Changing completion rules or database keys remain outside this change.

## Decisions

Check the actual storage key and its season, tournament and phase scope. Group normalized candidates before diffing. Compare persisted fields once per key. Reject the affected tournament before writing standings or fixtures if candidates disagree. Recheck the baseline inside the transaction.

## Risks / Trade-offs

Verify atomic rejection and replay twice in PostgreSQL. Assert unchanged standings, fixtures and unrelated tournaments. A failing replay blocks rollout. Keep diagnostics limited to step names, reason codes and counts.

## Migration Plan

Ship independently after focused regression tests and CI. Revert the scoped code change if needed. Leave historical data untouched during rollback.
