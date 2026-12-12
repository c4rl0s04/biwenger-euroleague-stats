---
title: December sync reliability review
description: Independent review of replay safety, player reconciliation and operator signals on December 12, 2026.
audience:
  - maintainer
  - operator
status: active
---

# December sync reliability review

Reviewed [main at d9ae9dc](https://github.com/c4rl0s04/biwenger-euroleague-stats/tree/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd) on 2026-12-12. This supplements the [writer inventory](sync-and-persistence-audit.md). Paths and line numbers below refer to that revision. Independent reviewers examined orchestration, persistence and identity resolution. No production writes or workflow changes were made.

## Follow-up on main at `36c5e919`

The observations below describe the original snapshot. [PR 271](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/271) now groups lineup aliases before publication, reports incomplete final results as pending and selects the latest unambiguous prediction before comparison. The raw prediction helper probe bypasses that selection. Conflicting tournament fixtures still require separate handling.

[PR 266](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/266) now holds both lifecycle locks on one connection through commit or rollback. The disposable PostgreSQL test confirmed release on both paths. Neither fix changes how the manager reports an unsuccessful isolated repair.

## What ran

The [routine run](https://github.com/c4rl0s04/biwenger-euroleague-stats/actions/runs/48933925408) finished successfully around 05:18 UTC after about 17 minutes. Of 13 step outcomes, eight reported updates, three were unchanged, price history had no work and official master data was pending. The run reported three official games, 60 fantasy scores and six lineup snapshots. These counters describe one run. They cannot establish completeness across all historical rounds.

The independent [portrait proposal](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/257) remains outside that result. HTTP 429 means the collector was rate limited. It provides no evidence about whether an individual profile has a photo. Keep separate counts for requests throttled, pages fetched without a usable image, unknown codes and images actually saved. Preserve prior URLs on collection failure. Require a successful collection and read-only manifest comparison before enabling the schedule. This review did not reproduce the November collection or establish the cause of the rate limit.

## Review map

Follow [pipeline.ts](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/pipeline.ts) for mode selection and [modules](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules) for each step. The table identifies the boundary to check when investigating an incomplete run. Routine execution alone does not exercise all 15 steps.

| Step                    | Authoritative input and write boundary                          | Recovery check                                          |
| ----------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| biwenger-catalog        | Fantasy identities, teams and season attributes                 | Check season membership separately from ownership       |
| biwenger-price-history  | Player detail, dated prices and checkpoint, delegated biography | Check checkpoint before interpreting no work            |
| euroleague-master-data  | Official profiles, mappings, standings and delegated schedule   | Check catalog inclusion and pending reasons             |
| euroleague-postseason   | Official schedule and outstanding scores                        | Preserve known scores on incomplete returns             |
| match-linking           | Fantasy rounds and official codes                               | Inspect ambiguous candidates before replay              |
| biwenger-users          | League members and season status                                | Confirm full coverage before deactivation               |
| euroleague-games        | Game data, sporting stats, plays and shots                      | Check missing mapped stats even with stable checksum    |
| biwenger-fantasy-points | Fantasy points by canonical round and player                    | Distinguish zero from absence after game replay         |
| biwenger-lineups        | Manager lineup and round result                                 | Compare all aliases of the canonical round              |
| biwenger-board          | Events, bids, payments and predictions                          | Check late bids and repeated keys                       |
| biwenger-squads         | Season ownership                                                | Verify complete roster before clearing owners           |
| biwenger-market         | Daily listings                                                  | Compare only the target day                             |
| biwenger-tournaments    | Tournament, phases, fixtures and standings                      | Check partial scores and fixture key collisions         |
| initial-squads          | Derived opening roster                                          | Check input coverage and fingerprint before replacement |
| user-colors             | Membership order and color index                                | Verify membership stability before publishing           |

## Findings and acceptance tests

P1 indicates potential replacement of valid data or concurrent lifecycle writes. P2 indicates incorrect state, incomplete recovery or misleading reporting. Local reproductions demonstrate behavior under controlled inputs. No production corruption was established.

### Historical P1 — Multiple source rounds can replace one lineup

A temporary test using the fixture in `biwenger-lineups/biwenger-lineups.test.ts` returned rounds 900 and 901 (regular and postponed) resolving to 5142. It observed **two service calls**. See `src/lib/sync/__tests__/rounds.test.ts:50-58` for actual alias resolution. The [orchestrator](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-lineups/index.ts#L38) processes both, the [service](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-lineups/service.ts#L91) reads the target again and the [mutation](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/db/mutations/lineups.ts#L27) replaces it. Two different valid snapshots can therefore pass successive state checks. The test exercised dispatch only. A real disagreement remains unverified.

Group by season, canonical round and manager before publishing. Collapse equivalent snapshots and retain the prior row on disagreement. Test both input orders and repeat each against disposable PostgreSQL. Expect one write for equivalent data and a pending reason with zero writes for incompatible data.

### Historical P1 — Season maintenance can race with sync

[Season lifecycle](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/scripts/db/season-lifecycle.ts#L17) releases its advisory locks in the helper before the freeze update. Pool queries also lack guaranteed session affinity. A sync could start between the check and the update. The [hosted session check](https://github.com/c4rl0s04/biwenger-euroleague-stats/actions/runs/48872030002) tested retention and release with a test key on the sync connection path. It does not cover this maintenance window.

The original recommendation was implemented in [#266](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/266) on main. Keep both keys on one checked-out connection through commit or rollback. Pause immediately before the update and verify a second session cannot acquire either key until release, including on failure.

### P2 — Successful exit can hide incomplete recovery

In [the integration fixture](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/__tests__/pipeline.integration.test.ts#L372), changing an opening price invalidated coverage. A temporary assertion confirmed that the isolated step returned `blocked` while the run returned `completed`. The previous snapshot survived. [Manager aggregation](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/manager.ts#L411) and [CLI mapping](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/index.ts#L93) imply exit 0. Normal lock contention already returns 75. Check the step reason before accepting a manual repair.

Separately, [lineup reporting](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-lineups/index.ts#L133) returned `no_work` with six missing results and one incomplete skipped round in the existing old-round fixture. Prioritize unresolved coverage over empty eligibility. Test isolated blocked and conflicting repairs for a distinct unsuccessful outcome, keep genuine empty runs successful and allow independent routine steps to finish. Include the step, canonical ID, reason and committed count in the final summary.

### P2 — Duplicate keys undermine replay

Run [comparePredictions](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-board/compare.ts#L16) with results A and B sharing one user, round and hit count. Start empty and use the last proposed row as the next saved state. Three local calls proposed `[A,B]`, `[A]`, then `[B]`. The [writer](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/db/mutations/board-events.ts#L26) validates against one baseline and applies changes sequentially. This was an in-memory simulation. Provider frequency is unknown.

The same risk exists for repeated fixture IDs in [tournament comparison](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-tournaments/compare.ts#L60) and [publication](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/db/mutations/tournaments.ts#L313). Group within each publication unit before comparison. Collapse identical duplicates and reject contradictory keys with a reason. Run twice in both orders and assert stable rows and zero updates on replay.

### P2 — Partial scores can finish a tournament

[computeTournamentStatus](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-tournaments/prepare.ts#L19) returned `finished` locally for an active tournament with one active fixture scoring 5 against null. Truthiness also treats two zeroes as absent. Respect explicit status and require both scores when inferring completion under the provider contract. Cover partial, zero, pending and final fixtures.

### P2 — Late bids can remain missing

[Board ingestion](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/biwenger-board/index.ts#L195) skips existing transfers and [transfer publication](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/db/mutations/board-transfer.ts#L17) inserts bids on creation. If the first payload omits bids, a complete replay can skip them. This is a static risk. Confirm whether the provider sends revisions, then reconcile bids atomically for a known transfer only with complete evidence. Test absent, complete and repeated complete payloads without duplicating transfers.

## Identity and performance observations

The routine master step reported 309 profiles, 307 mapped and one pending. These figures leave one profile unaccounted for by those two counts. Record mutually exclusive dispositions, including ignored and skipped records, before assigning a cause.

A read-only season 2026-27 check found P015557 pending without a player or portrait. Fantasy ID 3449 shared the surname and team 568 mapped to MIL. A controlled unique-candidate fixture matched by surname with the [full catalog](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/euroleague-master-data/compare.ts#L10) and remained unresolved on the [game path](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/euroleague-master-data/index.ts#L113). This does not establish identity or prove presence in the fetched catalog. Check the actual profile set, competing codes and membership in a read-only preview. Retain the stricter game rule. [Game persistence](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/db/mutations/official/game-data.ts#L266) skips unresolved players. After confirmation, replay only affected games with missing official rows and verify unchanged fantasy points.

Match linking took 116.85 seconds across 24 rounds without changes. Tournaments took 162.24 seconds for one tournament. Measure provider wait, database time and query counts separately before optimizing. [Game comparison](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/euroleague-games/game.ts#L52) and [transactional revalidation](https://github.com/c4rl0s04/biwenger-euroleague-stats/blob/d9ae9dc02ce73e02a1cc6c5e25076a348edf5edd/src/lib/sync/modules/euroleague-games/apply.ts#L21) also load mapping state twice per written game. If profiling warrants it, index each snapshot in memory while preserving collisions and the second read. No causal link to the two measured durations was established.

## Verification and recommended sequence

1. Keep the existing alias, incomplete lineup and lifecycle regression tests green. Verify prediction replay through the full selection path.
2. Make incomplete recovery visible, then address tournament status, duplicate fixture IDs and late bids. Convert the temporary probes above into regression tests asserting the corrected outcomes.
3. Reconcile identity counters, measure phase latency and validate portraits independently.

Run from the audited revision with local PostgreSQL binaries available.

```sh
RUN_SYNC_MODULE_DB_TESTS=true RUN_SYNC_LOCK_DB_TESTS=true \
RUN_PRICE_HISTORY_DB_TESTS=true RUN_FANTASY_POINTS_DB_TESTS=true \
RUN_POSTSEASON_DB_TESTS=true SKIP_DB=true npm run test:run -- --maxWorkers=2 src/lib/sync
npm run architecture:check
npm run db:audit:schema:metadata
```

All 318 tests in 43 files passed, including the disposable PostgreSQL pipeline fixture with controlled providers, preview, bootstrap, routine, live, isolated and forced game paths. Two temporary test copies passed 11 tests including the extra assertions described above. They were removed after diagnosis. Architecture checks passed and metadata matched across 40 tables. Metadata checks compare the source and migration snapshot only. The suite does not measure live provider completeness, concurrency during an actual season transition or production data loss.
