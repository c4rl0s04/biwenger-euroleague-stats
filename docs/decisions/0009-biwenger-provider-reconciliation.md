---
title: 'ADR-0009: Shared Biwenger contracts and guarded reconciliation'
description: Proposed authority and ordering rules for scheduled imports and private commands.
audience:
  - maintainer
  - contributor
  - operator
  - agent
status: active
---

# ADR-0009: Shared Biwenger contracts and guarded reconciliation

- **Status:** proposed
- **Date:** 2026-12-14
- **Supersedes:** none

## Context

The [brief](../architecture/biwenger-provider-brief.md) describes the seller race and its acceptance tests. [ADR-0004](0004-single-source-declarative-sync.md) assigns current ownership to squad sync. The seller path now also clears a confirmed departure. Two independent policies for the same field would let an older observation undo a confirmed update.

## Decision

### Separate transport, evidence and publication

Use `src/features/provider/server.ts` as the sole public server entry point for Biwenger resource operations. Keep transport, endpoint construction, runtime validation, typed results and error classification in the provider feature. Group operations by resource, starting with accounts, offers and squads. Migrate one caller at a time through the existing adapter. Remove an adapter only after checking remaining consumers.

| Responsibility    | Scheduled import                                               | Personal command                                                                                                                  |
| ----------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Access            | Explicit configured league and writable season                 | Authenticated manager, verified league and personal credentials under [ADR-0006](0006-encrypted-personal-provider-credentials.md) |
| Evidence          | Complete validated squad coverage for active members           | Current account, selected incoming offer and affected player                                                                      |
| Business decision | Sync compares the complete snapshot with its original baseline | Market service checks eligibility and interprets departure                                                                        |
| Publication       | Replace a complete season projection under the ownership guard | Clear only the expected seller under the same ownership policy                                                                    |

Bind access per call. Never fall back to scheduled credentials for a private operation. Keep database access, session lookup and Next.js cache invalidation outside reusable resource parsers. Export no raw provider body or credential to a client. Keep shared ownership write rules in one server-side persistence boundary, with distinct full replacement and conditional departure operations. The seller cannot assign a buyer or fabricate history.

### Decide what a response proves

1. Resolve the actor and writable season before sending. Verify the current offer belongs to that account, is pending and names exactly the expected owned player. Missing or contradictory evidence stops the attempt.
2. Send once with a bounded command deadline and zero automatic retries. Define the deadline against the route budget in the contract proposal. The existing [client](../../src/features/provider/server/client.ts) applies its timeout to GET requests. A transport success or synthetic success wrapper alone cannot establish acceptance. Preserve evidence of empty or malformed bodies for classification without exposing payloads. Treat an empty reply as acknowledged only if the endpoint contract explicitly supports it.
3. Separate explicit rejection from unknown delivery. After a timeout, lost response or ambiguous reply, recover by authenticated reads only. Never infer that this particular offer succeeded solely because the player disappeared. Keep the last confirmed state when evidence is insufficient.
4. After acknowledgment, read the matching account again. A complete squad without the player confirms departure. An incomplete or mismatched response leaves departure pending. A confirmed departure permits a conditional local clear. A failed or conflicting write leaves persistence pending. Refresh only affected private views after commit. History remains pending until an identifiable board event arrives.

### Order concurrent writes

Before the first provider squad request, capture active membership and local ownership for the target season in one consistent database snapshot. Include unassigned players and row versions. Release the read transaction before network I/O. Use that original baseline throughout retrieval, comparison and publication.

At apply time, retain the existing transaction locks. Recheck season eligibility, membership, player keys, owners and versions before replacing any ownership. Reject the entire snapshot on a mismatch. Discard its provider data and retrieve again on a bounded read-only retry or the next sync. Never refresh just the expected baseline and reuse the old response.

For the seller, capture the local seller and version before sending. If the import commits first, the conditional seller write must preserve a changed row and request fresh reconciliation. If the seller commits first, the import must fail its original baseline check. Use PostgreSQL row versions only for equality within an attempt. They are neither clocks nor durable provider revisions. Unrelated row updates may cause safe extra conflicts.

**Residual risk.** A new request can still return an old provider view after the local commit. A local version check cannot order two provider responses. Before enabling automatic replacement in that case, establish a comparable provider revision or a durable record of pending departures with a defined resolution rule. Require fresh corroboration for conflicting ownership and defer unresolved changes. If this requires storage changes, return for separate approval. Do not promise protection across restarts from an in-memory marker.

## Consequences

The pilot can reuse current authentication and transport while testing resource contracts independently. A conservative conflict may delay a season refresh. Measure conflicts and extra reads before narrowing the guard. A bounded command deadline limits waiting but cannot cancel a mutation already processed by Biwenger.

This proposal requires agreement on the ownership exception to ADR-0004 and evidence for the provider lag policy before rollout. It introduces no new API, schema or deployment settings.

## Alternatives considered

- **Refresh the whole league after each command.** Adds unrelated provider calls and still permits an older import to commit last.
- **Hold a transaction during provider calls.** Extends lock duration across network retries and cannot establish provider freshness.
- **Use local completion timestamps.** A delayed response can finish last despite containing older data.
- **Extract a standalone SDK immediately.** Packaging would freeze uncertain endpoint contracts. Keep the resource layer portable until a second consumer outside this repository demonstrates the need.
