---
title: 'ADR-0010: Shared ownership reconciliation and durable departure evidence'
description: Accepted publication authority and restart protection for the seller pilot.
audience:
  - maintainer
  - contributor
  - operator
  - agent
status: active
---

# ADR-0010: Shared ownership reconciliation and durable departure evidence

- **Status:** accepted for architecture. Storage, migration and deployment require separate approval.
- **Date:** 2026-12-15
- **Supersedes:** none. Supplements [ADR-0009](0009-biwenger-provider-reconciliation.md).
- **Scope:** [stage 5A](../consolidation-roadmap.md#stage-5a-shared-reconciliation), [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207).

## Context

A roster can be stale during a sale or after a restart. [PR 302](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/302) detects intervening local writes. A later request can start with the correct local row and still return an earlier provider view. A null owner alone cannot distinguish a free player from a confirmed departure.

## Decision

### M2.1 — One ownership policy with two inputs

Use a server-only ownership feature for the two pilot writers. Provider methods own typed reads and commands. The CLI schedules retrieval and reports coverage. Market authorizes the actor, checks intent and dispatches at most once. Both pass normalized observations and the original local guard to ownership. Its repository performs the final check and atomic write. No locks span provider calls.

| Input                                    | Authority                                                                                                                         | Failure behavior                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Complete season snapshot                 | Replace assignments and certify coverage after rechecking season, league, memberships, player keys, versions and protected facts. | Reject the whole snapshot on contradiction, including apparent no-ops.         |
| Acknowledged offer plus verified absence | Clear only the expected seller under the original guard.                                                                          | Keep persistence pending on mismatch. Never assign a buyer or certify history. |
| Missing offer or preflight mismatch      | Stop dispatch and refresh the private view.                                                                                       | Preserve ownership and public listings.                                        |
| Unknown delivery                         | Permit authenticated recovery reads only.                                                                                         | Keep uncertainty visible. Never resend automatically.                          |

Immediate sales remain a separate legacy path. Before rollout, demonstrate that this writer cannot bypass active protection or block rollout pending a separately approved adaptation.

### M2.2 — Protect a committed departure

Write scoped evidence in the same transaction as the clear. Bind the season, source league, seller, player and stable operation identity. Recheck active protection under the publication locks. Keep private identifiers server-side. Retain the ordering evidence after resolution so an older observation cannot undo a later acquisition.

For example, after seller A loses player 7, a new full roster showing A again could mean lag or a legitimate repurchase. A roster showing B alone also cannot establish order. Require a comparable later transition for that player and scope plus a consistent full snapshot. A matching absence permits coverage while protection remains active. Leave unrelated free players eligible for ordinary assignment.

**Decision required before storage work.** Prove the identity and ordering source against the client contract. There is currently no verified comparable revision. If none exists, design and approve a separate resolution procedure before enabling conflicting publication. No expiry, repeated response, API version or local timestamp establishes recency.

### Delivery and recovery

Build M2.1 on the reviewed concurrency changes in #302. Keep its regression suite and coordinate dependent branches before merging. M2.2 supplies the restart evidence for M2. Validate both together before closing M2. M3 owns the earlier crash window between dispatch and local commit. Reuse an agreed correlation identity. Without reliable evidence, report unknown. A departure record alone cannot prove which command succeeded.

## Consequences

An unresolved contradiction can block league-wide coverage. Measure conflicts and pending reasons without raw payloads. Test ordinary assignments, legitimate repurchase, stale replay and rollback with disposable data. On rollback pause affected writes and retain evidence. This decision grants no schema, migration, deployment or provider access approval.

## Alternatives considered

- Independent policies in sync and market can diverge on the same row.
- A generic reconciliation framework would obscure resource-specific authority before a second use case is validated.
- An in-memory flag disappears on restart. Blocking every null owner also prevents ordinary first assignments.
- Treating every private read as a database update confuses pending offers with public listings and partial observations with full coverage.
