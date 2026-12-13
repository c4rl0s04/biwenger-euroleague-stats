# Design

## Context

Existing board transfers bypass insertion, so bids supplied later may remain missing. See the [sync audit](../../../docs/audits/2026-12-sync-reliability.md).

## Goals / Non-Goals

Reconcile verified late bids for an existing transfer while preserving known history. Reissuing transfers, submitting bids, destructive replacement and schema changes remain outside this change.

## Decisions

Verify transfer identity, bid keys and the meaning of omitted, partial and complete collections before enabling writes. Compare children even for an existing parent. Add only provably missing bids in a transaction with a baseline check. Defer ambiguous updates with a safe reason. Synthetic replay proves local behavior only.

## Risks / Trade-offs

Assert a single transfer, complete known bids and zero replay writes in PostgreSQL. Inject a failure midway and verify rollback. A failing replay blocks rollout. Keep diagnostics limited to step names, reason codes and counts.

## Migration Plan

Ship independently after focused regression tests and CI. Revert the scoped code change if needed. Leave historical data untouched during rollback.
