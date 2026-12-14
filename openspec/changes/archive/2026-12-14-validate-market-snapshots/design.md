# Design

## Context

The last listing for a player wins even when reversing input changes the seller or price. See the [sync audit](../../../../docs/audits/2026-12-sync-reliability.md).

## Goals / Non-Goals

Validate daily listing identity before replacing the saved day. Live sales, bids, listing schema changes and historical cleanup remain outside this change.

## Decisions

Check provider identity against the daily storage key. Normalize player representation, seller ID and price fallback before grouping. Collapse equal listings. Stop before replacing the day if competing listings cannot be represented safely. If multiple valid listings require new keys, defer that schema decision.

## Risks / Trade-offs

Verify preservation of the target and neighboring days on rejection, then replay a valid snapshot twice and check write counts. A failing replay blocks rollout. Keep diagnostics limited to step names, reason codes and counts.

## Migration Plan

Ship independently after focused regression tests and CI. Revert the scoped code change if needed. Leave historical data untouched during rollback.
