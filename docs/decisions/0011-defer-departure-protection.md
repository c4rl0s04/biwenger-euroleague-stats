---
title: 'ADR-0011: Defer durable departure protection'
description: Preserve concurrency checks and allow complete subsequent imports without a departure ledger.
audience:
  - maintainer
  - contributor
  - operator
  - agent
status: active
---

# ADR-0011: Defer durable departure protection

- **Status:** accepted
- **Date:** 2026-12-15
- **Supersedes:** the cross-attempt freshness requirement in [ADR-0009](0009-biwenger-provider-reconciliation.md) and the durable protection and rollout prerequisites in [ADR-0010](0010-ownership-reconciliation.md). All other safeguards remain in force.

## Context

A paused import can overwrite a concurrent sale. We reproduced that race with two PostgreSQL sessions. We have no observed case of an independently retrieved, complete roster reverting a previously verified departure because of provider lag. The current contract supplies no comparable player revision. Blocking every such reassignment could stop coverage for a whole league after a legitimate repurchase.

## Decision

Keep preflight, one acceptance attempt and postflight verification. Only an acknowledged acceptance plus a complete matching squad proving departure permits clearing the expected seller under the original local guard. A null owner conveys no buyer or transfer history.

For each scheduled import, capture a consistent baseline before retrieval. Recheck eligibility, league, memberships, player keys, nullable owners and versions before any writes or coverage, even on a replay. Discard conflicting observations. A subsequent independently retrieved, valid full roster with a stable baseline is authoritative for current ownership, including reassignment to a former seller. No second provider check, durable record or expiry is required.

Defer M2.2. M3 may proceed after M2 and M2.1 integrate with passing CI. Unknown delivery still requires authenticated reads without resubmission. A roster alone cannot confirm which operation succeeded.

## Consequences

Independent provider reads may still be stale. This is an accepted risk, not a consistency guarantee. Reopen [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207) for investigation if a reproducible stale reassignment or documented provider lag affects this flow. Capture redacted evidence distinguishing a stale read from a real repurchase. Require an ordering or resolution policy and separate schema approval before pursuing durable protection.

## Alternatives considered

A durable ledger adds another writer and needs reliable resolution evidence. Repeated reads and elapsed time cannot establish remote order. Neither justifies delaying seller recovery today.
