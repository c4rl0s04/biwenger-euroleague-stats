# Design

## Context

A single nonzero score can close a tournament while two zero scores can look absent. See the [sync audit](../../../../docs/audits/2026-12-sync-reliability.md).

## Goals / Non-Goals

Respect explicit tournament and fixture states and require sufficient evidence for inferred completion. Fixture identity, duplicate resolution and historical backfills remain outside this change.

## Decisions

Evaluate explicit tournament state first. Preserve unambiguous winner evidence when status is absent. Otherwise require a nonempty set of completed fixtures. Use presence and validity checks for both scores only where the provider allows inference. Keep incomplete evidence separate from stored scores.

## Risks / Trade-offs

Persist partial and complete snapshots in disposable PostgreSQL and verify status and score preservation on replay. A failing replay blocks rollout. Keep diagnostics limited to step names, reason codes and counts.

## Migration Plan

Ship independently after focused regression tests and CI. Revert the scoped code change if needed. Leave historical data untouched during rollback.
