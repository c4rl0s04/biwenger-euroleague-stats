# Design

## Context

An isolated repair can report success when the requested step returns blocked or conflict. See the [sync audit](../../../../docs/audits/2026-12-sync-reliability.md).

## Goals / Non-Goals

Expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts. Changing schedules, pending semantics or full-run dependency policy remain outside this change.

## Decisions

Classify the selected step after prerequisite evaluation. Keep its reason and distinguish committed writes from proposals. Propagate the result through every wrapper so automation sees the same outcome. Reserve exit 1 for failures and 75 for routine lock contention.

## Risks / Trade-offs

Verify wrapper exit codes, reporter output and independent full-run progress with focused integration tests. A failing replay blocks rollout. Keep diagnostics limited to step names, reason codes and counts.

## Migration Plan

Ship independently after focused regression tests and CI. Revert the scoped code change if needed. Leave historical data untouched during rollback.
