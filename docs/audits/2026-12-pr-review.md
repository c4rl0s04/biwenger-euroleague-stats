---
title: December pull request review
description: Dispositions, evidence and follow-up checks for the fifteen pull requests in the consolidation queue.
audience:
  - maintainer
  - agent
status: active
---

# December pull request review

Reviewed on 2026-12-12 against main at `99ccf220`. The [roadmap](../consolidation-roadmap.md#handoff-checkpoint) records the first two reviews, #280 at `e4a825ce` with documentation corrections in `da3c5626` and #270 at `72d770be`. Integrate #280 after CI and revise #270 before using its repair order. This completes the queue review. Recommendations do not change GitHub state or constitute approval.

## Remaining thirteen heads

The merge column uses local `git merge-tree --write-tree` against main, except #253 against #247 at `1b43f29f` and #87 against its manual bidding base `7e35d74e`. Both stacked heads also need comparison with main. CI describes historical runs on the reviewed heads. A green run does not cover subsequent base changes. File references below refer to the reviewed heads unless marked main.

| PR                                                                     | Head                                                                                                              | Merge    | CI           | Recommendation |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------- | ------------ | -------------- |
| [#266](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/266) | [9f846e67](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/9f846e67729db8eac1677a088c97cdcd51f61b25) | Clean    | Passed       | Integrate      |
| [#265](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/265) | [db31387a](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/db31387a92cea16d297fc8be463b12c3f0ff45c7) | Clean    | Passed       | Revise         |
| [#264](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/264) | [ae1cd19a](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/ae1cd19a90f2575012ef889ce431ed94488e9d29) | Clean    | Failed       | Revise         |
| [#263](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/263) | [c6b1986d](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/c6b1986d05fe28f38bc10296cbe697c2deab0064) | Clean    | Passed       | Revise         |
| [#257](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/257) | [fa902a2c](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/fa902a2cc724db2064e0affc0d2d6571cb1ac4c3) | Clean    | Passed       | Defer          |
| [#253](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/253) | [2d5b35cc](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/2d5b35ccedf627f9fbfa555b04f983398881f352) | Conflict | No run found | Revise         |
| [#248](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/248) | [c9115b0c](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/c9115b0c196a506d35268c5cdfceae4e7582ca66) | Conflict | Passed       | Superseded     |
| [#247](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/247) | [1b43f29f](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/1b43f29ff843b8005d6550452809472556ee7e0a) | Clean    | Passed       | Revise         |
| [#236](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/236) | [353e6f5f](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/353e6f5f7399ab7d0a4aff23055613e6f012a704) | Clean    | Passed       | Integrate      |
| [#129](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/129) | [4275bafa](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/4275bafa8fa897c6d49c99f0d401bcf1a77f154c) | Conflict | Failed       | Salvage        |
| [#128](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/128) | [9b47650f](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/9b47650f1aadcf10a201c9d035afba688c06d434) | Clean    | Passed       | Salvage        |
| [#89](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/89)   | [38ef6603](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/38ef6603a9b238d1808a48b6fb34ec20d25bb5ee) | Conflict | Passed       | Salvage        |
| [#87](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/87)   | [df74fc9b](https://github.com/c4rl0s04/biwenger-euroleague-stats/commit/df74fc9bc48b728c3abe0750ea2c5100ae2d1e40) | Conflict | Failed       | Defer          |

## Standards and operational risk

- **#266** — `scripts/db/season-lifecycle.ts:17–32,41,69` runs both operations on a single checked-out connection with transaction-scoped locks. The transaction helper matches main byte for byte. Preserve that implementation when integrating.
- **#247** — `market-command.repository.ts:28–45` takes a read-season snapshot and checks writability only when clearing ownership after the remote operation. Resolve and authorize the writable target before sending, then recheck on write. In `market-command.service.ts:317–321`, a false update result is ignored and a thrown write leaves departure set. Expose both remote departure and local persistence independently.
- **#253** — `LineupClient.js:38,107,311` tracks one persistent notice. Associate it with the relevant acceptance and clear or refresh it deliberately. Resolve the conflict with #247 without dropping its pending-departure notice.
- **#89** — `PersonalBidsScreen.tsx:121–154` preloads three counters and adjacent listings. `live-bidding.service.ts` removes delays even on shared reads. Keep the own-listing explanation and request deduplication. Retain explicit user selection and avoid speculative requests until entitlement and rate limits are proven.
- **#87** — `personal-bids.service.ts:280–303` sends a bid and records submission inside one catch boundary. A successful POST followed by a database failure can fall through to a skipped result. Require durable uncertainty, no automatic resend and a test simulating this sequence. The proposed migration collides with `0021_prediction_phases.sql`. Treat automated spending as a separate approval decision.
- **#257** — `.github/workflows/sync-euroleague.yml:54–75` schedules collection and database application together. Hold activation until [issue 273](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/273) has successful collection and read-only manifest evidence. Preserve existing portraits on throttling.
- **#236** — `assistant-provider.service.ts:78–92` accepts nonempty output text. Add a follow-up case for incomplete output caused by the new cap. Keep account-wide limits tracked in [issue 160](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/160).
- **#128 and #129** — The historical plan preserves a single-account allowlist at `configuration-simplification-plan.md:53`. The later proposal explicitly removes it at line 65 and changes `personal-bids.service.ts:11–28`. Record the intended access decision separately before porting it. Split season resolution, configuration, policy and schema changes. The second proposed `0021` also conflicts with main. Never reuse either old migration journal as-is.
- **#263, #264 and #265** — #263 changes Playwright to 1.65.2 while `scripts/e2e/Dockerfile:2` pins 1.65.1. Align the image and package. #263 and #264 conflict in both package files. #265 changes Next to 16.5 while #264 changes the corresponding analyzer and lint packages. Regenerate the lockfile for the chosen versions and validate the combined browser environment. Review unrelated dependency bumps separately.

## Scope and acceptance

| PR   | Outcome and next check                                                                                                                                                                                                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #266 | Meets the maintenance lock goal. The disposable test proved exclusion during the operation and release on commit and rollback. Recheck the integrated result for [issue 272](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/272).                                                                                                                      |
| #247 | `offer-acceptance.provider.ts:38–49,76` checks recipient against the returned account but does not independently bind that account to the requested actor. The follow-up reads players alone. Test wrong account, ambiguous acknowledgment, stale row and lost read before completing [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). |
| #253 | History is independently pending as proposed. Reapply after #247, then test both notices together on desktop and mobile.                                                                                                                                                                                                                                             |
| #89  | The proposal expands free counts to Ultra. Confirm the capability before relaxing the current Premium-only check. Retest own listings, denied counts and request volume.                                                                                                                                                                                             |
| #87  | Conditional execution is separate from the manual rollout. The [failed test run](https://github.com/c4rl0s04/biwenger-euroleague-stats/actions/runs/37195134790) includes route inventory and count mismatches. Rebuild only after explicit scope approval and recovery design.                                                                                      |
| #248 | Main already supports missing portraits via [PR 258](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/258) and reordered names with ambiguity checks in `euroleague-master-data/mappings.ts:93–176`. The old mapping file was deleted. Retain only genuinely missing fixtures. This does not resolve every pending identity.                               |
| #257 | Implements 02:17 UTC collection and uses the same temporary file for application. Tests confirm workflow structure only.                                                                                                                                                                                                                                             |
| #236 | Meets the 2,048 output-token request limit on both providers. This is a partial cost control.                                                                                                                                                                                                                                                                        |
| #128 | Keep the responsibility map and cutover checks as inputs to a current decision. Supersede stale implementation instructions after reconciling #129.                                                                                                                                                                                                                  |
| #129 | The 119-file change includes the access expansion in its description. Its [test run](https://github.com/c4rl0s04/biwenger-euroleague-stats/actions/runs/42206621035) failed with missing DATABASE_URL. Restore isolated test setup without supplying real credentials. Use the current sync modules instead of removed steps.                                        |
| #263 | The patch updates Playwright and its core dependency. Rebuild and exercise the matching image.                                                                                                                                                                                                                                                                       |
| #264 | The requested tools are updated. The [browser run](https://github.com/c4rl0s04/biwenger-euroleague-stats/actions/runs/47788183117) failed on feature screens in desktop and phone projects and on mobile home. Compare with the same base before attributing failures to a dependency.                                                                               |
| #265 | The eight runtime updates are present and passed their branch CI. Retest Next with matching tooling before integrating this group.                                                                                                                                                                                                                                   |

## Local evidence

`git diff --check BASE...HEAD` passed for all thirteen comparisons. Merge simulations did not change branches. All focused commands below used `--maxWorkers=2` and passed. Counts include repeated tests across different revisions.

| Revision                        | Command                                                                                                                               | Passed |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -----: |
| #247                            | `SKIP_DB=true npm run test:run -- src/features/market/commands src/app/api/market`                                                    |     83 |
| #236                            | `SKIP_DB=true npm run test:run -- src/features/assistant/__tests__/assistant-provider.service.test.ts`                                |      2 |
| #257                            | `SKIP_DB=true npm run test:run -- src/lib/sync/__tests__/workflow-config.test.ts`                                                     |      5 |
| #248                            | `SKIP_DB=true npm run test:run -- src/lib/sync/__tests__/official-mapping.test.ts src/features/search/server/search.contract.test.ts` |     19 |
| Main source in #280             | `npm run test:run -- src/lib/sync/__tests__/official-mapping.test.ts src/features/search/server/search.contract.test.ts`              |     27 |
| #266 local branch at `796094b5` | `RUN_SYNC_LOCK_DB_TESTS=true SKIP_DB=true npm run test:run -- scripts/db/season-lifecycle.integration.test.ts`                        |      1 |

The local #266 checkout was ahead of the hosted head. `git diff --exit-code 9f846e67 HEAD` restricted to the lifecycle script, integration test, disposable Postgres helper and transaction helper confirmed identical files. No live provider operations, production database checks, browser reruns, dependency installation or CI reruns were performed.
