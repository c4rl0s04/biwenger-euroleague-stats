---
title: Biwenger integration brief
description: Scope and acceptance criteria for sharing Biwenger operations between scheduled sync and private user actions.
audience:
  - maintainer
  - contributor
  - agent
status: active
---

# Biwenger integration brief

**Stage 3 · L · Accepted.** Track delivery in [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). Follow [ADR-0009](../decisions/0009-biwenger-provider-reconciliation.md) for the agreed authority, freshness and isolation rules. This brief authorizes no runtime changes.

## Who needs this

- A manager accepting an offer needs to know whether Biwenger accepted it, whether the player left the squad and whether the app caught up. A timeout must not encourage a second sale.
- A sync operator needs to distinguish an old snapshot from a failed request and recover without replaying a command.
- A contributor should be able to change a provider response parser once and test both consumers without credentials.

## What already works

The [provider entry point](../../src/features/provider/server.ts) exports a server-only client, separate read and command policies and personal access helpers. The [legacy adapter](../../src/lib/api/biwenger-client.js) already delegates transport to that client. The remaining duplication concerns resource contracts and interpretation of replies.

The [seller service](../../src/features/market/commands/server/services/market-command.service.ts) already checks an incoming offer, sends one command and checks departure. Its [repository](../../src/features/market/commands/server/repositories/market-command.repository.ts) guards the seller update by season, actor and row version. Keep those protections and the separate history result.

## Failure to reproduce first

Use a synthetic manager A and player P in one writable season.

| Order | Scheduled squad import                                               | Seller action                                              | Local owner |
| ----- | -------------------------------------------------------------------- | ---------------------------------------------------------- | ----------- |
| 1     | Reads P in A's squad                                                 |                                                            | A           |
| 2     | Pauses before comparison                                             | Biwenger confirms departure and the guarded update commits | Unassigned  |
| 3     | Reads local ownership for the first time                             |                                                            | Unassigned  |
| 4     | Compares against that late baseline and can publish its old response |                                                            | A again     |

Originally the squad step read ownership after retrieval and could miss step 2. The [squad step](../../src/lib/sync/modules/biwenger-squads/index.ts) now captures ownership before retrieval. The [publication transaction](../../src/features/ownership/server/repositories/publication.ts) rechecks that snapshot even on replay. A stale response after restart still requires separate protection.

## Scope and limits

Start with a single incoming offer for one player. Share typed reads and reply validation where the endpoints have equivalent semantics. Keep private account reads distinct from league-wide squad imports. Preserve current routes, response envelopes, access controls, cache policies, scheduled fallback and sync phases.

Defer a published package, a new credential system, database migrations, durable background jobs, schedule changes and a general rewrite. No real provider mutations or production data are required. Listing, withdrawal, personal bid and lineup operations each need their own evidence and approval. The board remains the source for transfer history.

## Review gates

1. **Contracts.** Synthetic replies exercise missing fields, wrong account, duplicates, explicit rejection, empty success bodies and timeouts. Invalid preflight sends zero commands. A valid attempt sends exactly one. Recovery sends zero.
2. **Ordering.** Use two disposable PostgreSQL sessions and a paused provider stub to reproduce the table above. Reverse the commit order, change membership, repeat a snapshot and switch season. A stale writer changes zero rows. An unchanged replay commits no extra ownership writes.
3. **Seller experience.** Verify separately a delayed departure, a lost local write race and delayed history. Confirm the UI communicates what remains pending without offering an automatic resend. Verify private reads cannot cross accounts.
4. **Rollout.** Keep the existing transport during migration. Record conflicts, confirmed writes and pending outcomes without secrets or provider bodies. Roll back the affected consumer independently. Never replay a mutation during rollback.

## Delivery order

The [roadmap](../consolidation-roadmap.md) starts with these three independently reviewed M proposals under issue 207. Each requires explicit implementation approval.

| OpenSpec change                          | Outcome                                                                              | Prerequisite                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `centralize-biwenger-resource-contracts` | Validated private and scheduled reads, scoped identity and explicit command evidence | Existing server-only provider boundary                     |
| `guard-squad-sync-ownership`             | Reject stale publication and stale coverage, including unchanged snapshots           | Can be tested independently with the existing squad reader |
| `recover-seller-offer-outcomes`          | Recover by reading without repeating a sale or inventing history                     | Both preceding contracts verified before pilot rollout     |

Keep the last confirmed state if a later provider response conflicts without evidence of freshness. If that cannot be enforced across restarts without new storage, seek separate approval before rollout. The pilot excludes the immediate-sale shortcut, which currently clears ownership without a separate departure read. Track that migration with the remaining market actions.
