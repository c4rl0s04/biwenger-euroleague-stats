---
title: Technical consolidation roadmap
description: Review order for existing pull requests and the decisions needed to resume architecture, sync and Biwenger work.
audience:
  - maintainer
  - contributor
  - agent
status: active
---

# Technical consolidation roadmap

**Next: review [M5](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/315) and its impact on scheduled roster publication.** [The L2 audit](audits/2026-12-l2-sync.md) and [the two-stage flow](architecture/data-and-sync.md#l2-provider-reconciliation) underpin the [stage 6 proposals](#stage-6-sync-proposals). M3 shipped in [#307](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/307). [ADR-0011](decisions/0011-defer-departure-protection.md) still defers M2.2. See the [handoff checkpoint](#handoff-checkpoint) for the earlier review.

Use [GitHub PRs](https://github.com/c4rl0s04/biwenger-euroleague-stats/pulls) for current diffs, reviews and CI. Keep outstanding work in [GitHub Issues](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues). This note preserves sequencing and decisions. It does not authorize implementation, closure, merging or deployment.

## PR review queue

Snapshot on 2026-12-12, including the audit PR. Review each PR against its actual base and current main. Check existing tests, remaining gaps, overlap and dependent branches before resolving conflicts. A clean merge alone says nothing about correctness.

| Order | PRs                                                                                                                                                                                                                       | Decision to reach                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [#280](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/280) and [#270](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/270)                                                                         | Keep the architecture baseline and unique sync evidence. Reconcile older alias and prediction findings with merged [#271](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/271) before carrying them forward. |
| 2     | [#266](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/266)                                                                                                                                                    | Verify both locks stay on one connection through commit and rollback before season maintenance.                                                                                                                         |
| 3     | [#247](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/247) then [#253](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/253)                                                                        | Review seller ownership first. The history branch targets the seller branch. Preserve independent evidence for acknowledgment, departure, persistence and history.                                                      |
| 4     | [#89](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/89) and [#87](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/87)                                                                             | Check whether manual bid counts already cover the fix. Compare the scheduled bidding branch with its manual workspace base and current main. Keep automation a separate product decision.                               |
| 5     | [#248](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/248) and [#257](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/257)                                                                         | Evaluate identity matching independently of portrait collection. Keep scheduling gated by the rate-limit investigation.                                                                                                 |
| 6     | [#236](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/236)                                                                                                                                                    | Distinguish the response token cap from a cumulative account budget. Keep remaining cost controls tracked.                                                                                                              |
| 7     | [#128](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/128) then [#129](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/129)                                                                        | Compare the configuration plan with the implementation. Identify reusable pieces by season authority, environment and database boundaries before considering a broad merge.                                             |
| 8     | [#263](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/263), [#264](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/264) and [#265](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/265) | Compare package and lockfile changes against current versions. Check overlap between Playwright and grouped upgrades. Reassess CI on the resulting dependency set.                                                      |

For each PR record a recommendation in the review summary with its reviewed commit, evidence, dependency and next action. Choose **integrate**, **revise**, **salvage selected changes** or **superseded**. Name the replacement commit or issue for superseded work. Keep unresolved decisions visible even if the original branch closes.

**Exit criterion.** All 15 PRs have a disposition and any remaining risk has an owner or linked issue. Deferred PRs can stay open. Update the checkpoint below after each batch so the next session can start at the first undecided PR.

## After PR review

| Stage                              | Outcome                                                                                                                                     | Completion evidence                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2. Sync integrity                  | See the [stage 2 checkpoint](#stage-2-sync-integrity) for the five integrated repairs and regression coverage.                              | Regression tests cover contention, blocked repairs, contradictory inputs in both orders and idempotent replay.                                                                      |
| 3. Biwenger architecture (L)       | Agree on field authority, personal and scheduled access, freshness ordering, timeouts and read-only recovery.                               | Brief and ADR define how a stale sync is prevented from overwriting a confirmed command. Reuse the existing provider boundary.                                                      |
| 4. Provider contracts (M)          | Consolidate the typed reads and acknowledgments needed for the seller pilot.                                                                | Synthetic malformed replies, explicit failures and ambiguous timeouts cannot produce false confirmations or repeated writes.                                                        |
| 5A. Shared reconciliation (L)      | Share ownership decisions and guard overlapping writes under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). | Both consumers pass the [same publication checks](#stage-5a-shared-reconciliation), including unchanged replays.                                                                    |
| 5B. Seller recovery (M3)           | Integrated in [#307](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/307).                                                       | [Recovery specification](../openspec/specs/seller-offer-recovery/spec.md) and [verification record](../openspec/changes/archive/2026-12-15-recover-seller-offer-outcomes/tasks.md). |
| 5C. Provider reconciliation (L2)   | Resolve provider identities and field authority before comparing with local state. Keep sync as the orchestrator.                           | [Discovery exit criteria](#stage-5c-provider-reconciliation) and owner agreement on ADR-0012.                                                                                       |
| 6. Provider migrations (M changes) | Migrate shared identity and publication decisions, then extend the pilot to listings, withdrawals, personal bids and lineup saves.          | Verify each affected projection, private cache refresh and recovery independently.                                                                                                  |
| 7. Feature boundaries              | Move business decisions out of presentation as each domain changes. Address chart identity and route typing separately.                     | Check stable ID behavior, HTTP compatibility and desktop/mobile parity.                                                                                                             |
| 8. Season lifecycle (L)            | Recover applicable configuration work and resolve season authority, frozen writes and rollover.                                             | Rehearse on disposable data and verify rollback. Obtain separate approval for schema work.                                                                                          |

Escalate security, spending and data integrity risks as soon as confirmed. They can proceed independently of the provider sequence. For each remaining change, follow the [planning workflow](contributing/agent-workflow.md#planning-a-change). Reference the relevant issue and audit evidence in the proposal. Use an approved OpenSpec plan before implementing M changes.

## Stage 5A shared reconciliation

### Current state on 2026-12-15

- [M1](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/301) and [its archive](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/303) cover the seller pilot. The [provider](../src/features/provider/server/seller-resources.ts) owns private reads, scheduled squad parsing and the acceptance request. Other market and lineup services still construct commands.
- [M2](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/302) is integrated. It rejects overlapping writes and false coverage, including owner changes away and back.
- M2.1 routes the [squad step](../src/lib/sync/modules/biwenger-squads/index.ts) and [seller service](../src/features/market/commands/server/services/market-command.service.ts) through [ownership](../src/features/ownership/server.ts). Immediate sale still clears through market. Review that writer separately in stage 6.

### Accepted boundaries

```text
Scheduled import                         Authenticated seller service
  full roster retrieval                    preflight, one command, verification
           |                                            |
           +---- provider/server reads and commands ----+
           |                                            |
           +------ scoped, validated observations ------+
                                |
                   ownership reconciliation
                                |
                   guarded repository transaction
                                |
                 result to the original caller
```

- **Provider** owns endpoints, request bodies, response parsing, timeouts and command evidence. Keep scheduled and private credentials isolated. Resource methods return typed observations or explicit failures. They never decide database updates.
- **Callers** own scheduling, authorization, intent and sequencing. Sync retains batching, phase reporting, exit codes and downstream coverage. The seller service validates intent and decides whether to dispatch. Recovery receives read capabilities only. No transaction spans network I/O.
- **Ownership** exposes a server-only feature contract callable from both the CLI and market service. Move the comparison type and policy out of sync. Use distinct full-season and single-seller inputs. Share version and freshness rules. Keep offer eligibility in market. Avoid a generic engine for unrelated resources.
- **Repository** captures the original baseline and rechecks it atomically at publication. Return applied, unchanged, conflict or insufficient evidence with affected keys. Callers map results to existing contracts. Refresh affected private views after commit. A failed write leaves persistence pending.

### Evidence and permitted effects

| Observation                                                      | Action                                                                                                                    | Local effect                                                                                                                                                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offer missing, expired or changed before acceptance              | Send nothing. Refresh the private view and require fresh intent for changed terms.                                        | Private offers come from [account reads](../src/features/lineup/server/services/lineup-read.service.ts). The [schema](../src/lib/db/schema.ts) has no private offer projection. Preserve market listings, ownership and history. |
| Invalid, partial, duplicated or wrong-account reply              | Stop the operation. Distinguish invalid evidence from verified absence.                                                   | No destructive update or coverage.                                                                                                                                                                                               |
| Complete private squad excludes the player before dispatch       | Cancel acceptance. Request fresh guarded verification.                                                                    | Under ADR-0009, preflight alone cannot clear ownership. Any broader authority requires an explicit decision.                                                                                                                     |
| Acknowledged offer and complete matching squad confirm departure | Check the original seller, season, league, player and row version.                                                        | Clear only that seller and record protection atomically. Never infer the buyer, price or board event.                                                                                                                            |
| Timeout or ambiguous delivery                                    | Keep outcome unknown. Never resend automatically.                                                                         | A missing player alone cannot prove this offer succeeded. Keep history pending until a matching event.                                                                                                                           |
| Complete scheduled roster                                        | Compare the original season, league, memberships, player keys, nullable owners and versions under lock, even on a replay. | Only a verified full snapshot can replace ownership or certify coverage. On conflict discard the entire observation and retrieve again later.                                                                                    |

### Implementation order and exit criteria

1. **M2 and M2.1.** Keep the [shared policy](decisions/0010-ownership-reconciliation.md) and verify both PostgreSQL commit orders, stable replay, incomplete coverage, private access and single dispatch. A new complete roster can apply against its own unchanged baseline, including legitimate reacquisition.
2. **M2.2 deferred.** [ADR-0011](decisions/0011-defer-departure-protection.md) removes durable ordering from the release gate. The [proposal](../openspec/changes/protect-confirmed-departures/proposal.md) remains available if independent stale reads are demonstrated. No schema work is approved.
3. **Stage 5B integrated.** M3 recovers within the original request using private reads. An absent player alone cannot prove acceptance. Local persistence and board history can remain pending.

## Stage 5C Provider reconciliation

L2 covers Biwenger and EuroLeague Advanced API. Follow the [proposed flow](architecture/data-and-sync.md#l2-provider-reconciliation) and [ADR-0012](decisions/0012-biwenger-resource-boundaries.md). General backend and frontend consolidation stays in stage 7.

1. Trace the [Biwenger inventory](architecture/biwenger-resources.md) and the [EuroLeague client](../src/lib/api/euroleague/client.ts) to their consumers. Separate implemented calls, documented possibilities and unknowns. Keep each client independent.
2. Start with match linking. Characterize existing season bindings, player and team mappings, round and game identities, unresolved cases and conflicts. Demonstrate that pure decisions can run outside sync using normalized inputs and stored reference data.
3. For each projection, identify who owns each field, what counts as complete coverage and which versions must remain current. Exercise conflicting updates and replay against disposable PostgreSQL. Preserve separate fantasy and sporting writes.
4. Check the single-provider path with the private seller pilot and the scheduled and private market consumers. Neither needs a sporting API request.

### Stage 5C Biwenger resource boundaries

The market and seller work under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207) remains in scope. Keep personal reads transient unless there is a justified local projection. Retain the existing restrictions on paid reads and command recovery.

**Exit criteria.** Review the authority matrix, single-source exceptions and [acceptance cases](architecture/data-and-sync.md#l2-verification) with the owner. Every in-scope call needs an owner and evidence source. Every write needs an explicit guard and conflict outcome. Unknowns require safe fallbacks.

## Stage 6 Sync proposals

[PR 309](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/309), [PR 310](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/310) and [PR 311](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311) integrated the inventory, architecture proposal and audit. The [planning decisions](decisions/0012-biwenger-resource-boundaries.md#agreed-sync-criteria) settle the conservative fallbacks. They do not prove provider guarantees. Each change below still requires implementation approval.

| Proposal                                                                                                              | Audit             | Start and release conditions                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------- |
| [M4 · Scheduled snapshot validation](../openspec/changes/archive/2026-12-15-reject-failed-sync-snapshots/proposal.md) | F1 · R1           | Shipped in [#313](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/313).                 |
| [M5 · Authority for destructive replacement](../openspec/changes/guard-destructive-snapshot-coverage/proposal.md)     | F1 · R2, R11      | After M4. Require scope-specific evidence before removal. Preserve state when coverage is unknown. |
| [M6 · Deterministic game resolution](../openspec/changes/resolve-fantasy-game-identities/proposal.md)                 | F2 · R3, R8       | Independent of M4–M5. Start with the two input permutations.                                       |
| [M7 · Guarded match linking](../openspec/changes/guard-match-link-publication/proposal.md)                            | F3 · R4, R10      | Can start against current proposals. Verify alongside M6 before releasing the combined path.       |
| [M8 · Verified board history](../openspec/changes/verify-board-history-coverage/proposal.md)                          | F5 · R6           | Independent. Do not grant history coverage on unverifiable pages.                                  |
| [M9 · Full-run completion reporting](../openspec/changes/report-incomplete-sync-runs/proposal.md)                     | F4 · R5, R11, R12 | Independent. Release manager, CLI, job and runbook together.                                       |
| [M10 · Player identity extraction](../openspec/changes/extract-player-identity-decisions/proposal.md)                 | R8–R10, R12       | After identity regression gates. Require preview and game parity.                                  |
| [M11 · Shared market observations](../openspec/changes/share-market-observations/proposal.md)                         | R7, R9, R12       | After M4–M5. Require scheduled and private market parity.                                          |

M4–M7 address the three P1 findings. M8–M9 address P2. M10–M11 are behavior-preserving extractions. Keep the [15-step acceptance matrix](audits/2026-12-l2-sync.md#acceptance-matrix-for-all-15-steps) as a release gate across the series. Broader migration of sales, withdrawals, bids and lineup commands remains separate. No scheduled jobs, schema or production settings change during planning.

## Handoff checkpoint

The review covered all fifteen original PRs. The [individual review](audits/2026-12-pr-review.md) records the historical findings. Use these outcomes to resume work after 2026-12-13.

| Area                | Outcome and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentation       | [#280](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/280) recorded the baseline and [#270](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/270) pinned historical evidence and separated the issues addressed by [#271](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/271). See the [sync follow-up](audits/2026-12-sync-reliability.md).                                                                                                                                                                                          |
| Season maintenance  | [#266](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/266) integrated both transaction-scoped locks at `a4e7c261`. Keep the two-session regression for [issue 272](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/272).                                                                                                                                                                                                                                                                                                                       |
| Assistant           | [#236](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/236) integrated the 2,048-token cap at `36c5e919`. Account-wide spend controls remain in [issue 160](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/160).                                                                                                                                                                                                                                                                                                                               |
| Tooling             | [#281](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/281) replaced [#263](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/263), [#264](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/264) and [#265](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/265) at `505ba872`. Next and its tooling moved together, Playwright matches the browser image and Tailwind stayed at 4.1.18. Existing visual baselines passed CI.                                                                                                  |
| Identity            | [#248](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/248) was superseded by [#258](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/258) and the current mapping module. Track unresolved identities in [issue 250](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/250) and [issue 278](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/278).                                                                                                                                                                         |
| Configuration       | [#128](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/128) and [#129](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/129) were retired in favor of [issue 283](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/283). Preserve the responsibility map. Revisit access policy separately and never apply the conflicting 0021 migration.                                                                                                                                                                                             |
| Deferred operations | Keep [#87](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/87) under [issue 282](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/282) and [#257](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/257) under [issue 273](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/273). Neither automated bidding nor scheduled portrait writes were enabled.                                                                                                                                                                     |
| Market              | [PR 247](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/247) integrated seller confirmation and the history notice from PR 253 at `80d68036`. [PR 285](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/285) recovered manual count reuse from PR 89 at `ece23e41`. See [seller ownership](../openspec/specs/confirm-seller-ownership/spec.md) and [private counts](../openspec/specs/reuse-selected-bid-counts/spec.md). Keep remaining reconciliation work under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). |

## Stage 2 sync integrity

Follow the linked PRs for review evidence and the specifications for lasting behavior. Each repair has its own focused regression tests. Provider acknowledgment and freshness ordering belong to stage 3.

1. [#274](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/274) · [PR 289](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/289) · [sync-repair-outcomes](../openspec/specs/sync-repair-outcomes/spec.md) — Expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts.
2. [#275](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/275) · [PR 290](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/290) · [tournament-completion](../openspec/specs/tournament-completion/spec.md) — Respect explicit tournament and fixture states and require sufficient evidence for inferred completion.
3. [#276](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/276) · [PR 291](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/291) · [tournament-fixture-identity](../openspec/specs/tournament-fixture-identity/spec.md) — Resolve fixture identity before comparison and reject contradictory candidates atomically.
4. [#287](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/287) · [PR 292](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/292) · [daily-market-snapshots](../openspec/specs/daily-market-snapshots/spec.md) — Validate daily listing identity before replacing the saved day.
5. [#277](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/277) · [PR 293](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/293) · [transfer-bid-reconciliation](../openspec/specs/transfer-bid-reconciliation/spec.md) — Reconcile verified late bids for an existing transfer while preserving known history.

The local board contract provides no completeness marker for bids. Retain known history and defer conflicting amounts for the same bidder and transfer. The integration tests use synthetic responses and disposable PostgreSQL. They do not measure production impact.
