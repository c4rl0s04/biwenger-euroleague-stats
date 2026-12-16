# Tasks

## 1. Baseline

- [x] 1.1 Run the CLI with synthetic full, truncated and private observations through the actual adapters. Record which fields prove scope and terminal coverage. Treat unsupported proof as unknown. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [x] 2.1 Implement membership coverage and isolated repair checks. Test omission, verified departure and failure to certify opening rosters with only a partial baseline.
- [x] 2.2 Guard market replacement on scope and coverage. Test verified empty sales, conflict replay, wrong league and 05:00 Madrid rollover in summer and winter.

## 3. Verification

- [x] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-users src/lib/sync/modules/biwenger-market src/lib/sync/modules/initial-squads src/features/ownership src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [x] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.

## Verification evidence from the initial implementation

- The original 51 tests passed. Before the guard, a successful truncated standings response, a private empty market and isolated squad repair left one of two managers active, no listing and no owner for player 88. The synthetic CLI now returns 2 for each blocked repair and retains all three projections.
- Neither scheduled endpoint documents terminal coverage. The request supplies the league, resolved season and Madrid trading day. Echoed identifiers can contradict scope but cannot prove traversal. Only a trusted adapter can provide verified scope. Positive controls inject that evidence separately from the synthetic HTTP body and exercise the real PostgreSQL writers.
- The focused command above passed 53 tests on disposable PostgreSQL. The squad, provider, module boundary and pipeline dry-run suites passed another 100 tests. No tests were skipped.
- Operational limitation at the first checkpoint: without the expanded rules, real membership departures, listing removals, full roster publication and new opening roster certification remain blocked. Additions and updates without omissions can proceed for otherwise compatible observations. Full-run exit reporting is tracked separately.
- Rollback: suspend the affected replacements before reverting. Retain the saved projections until an authoritative read is available. No schema migration, production operation or real provider request was performed.
- All static checks in 3.2 passed, including 1,257 architecture modules, 158 documentation notes and 20 OpenSpec items. These results predate the revised acceptance rules.

## 4. Establish evidence before rollout

- [x] 4.1 Review R04, R03 and R06 against the client, public sources and existing CLI controls. Record the evidence limits in design.md. The focused investigation passed 71 tests including the disposable PostgreSQL reproduction.
- [x] 4.2 Run a normal CLI cycle against disposable PostgreSQL with synthetic responses and no coverage overrides. Demonstrate the current blocked roster step and retained ownership despite matching manager identities.
- [x] 4.3 Verify R04 with synthetic observations based on the recorded league projection. Cover first load, reordered IDs, additions, return, duplicate IDs, actor and league mismatches, equal-count disagreement, shared omission and independently confirmed departure. Check that a blocked proposal writes nothing.
- [x] 4.4 Verify R03 per manager. Cover correct identity and unique count, missing or invalid size, short or hidden lists, mixed ownership, a zero-size team with and without prior assignments, additional confirmation for clearing and stable replay. Change the per-manager sizes without changing the total and assert no new ownership or opening certification.
- [x] 4.5 Verify R06 with normal additions and price changes, conflicting duplicates, private visibility, omitted free and third-party listings, unfinished pagination, complete and unverified empty days, conflicting cycle signals and both seasonal 05:00 Madrid crossings. Assert that an unexplained omission preserves the entire day.

## 5. Restore and verify routine publication

- [x] 5.1 Implement the R04 projection and active-set decision. Verify ordinary membership updates and require evidence for each departure. Keep unsupported confirmation paths blocked.
- [x] 5.2 Implement R03 identity and size checks, fresh isolated repair and final R04 comparison. Exercise ownership baseline races, including a false no-op, and verify that failed checks withhold fresh opening coverage.
- [x] 5.3 Implement R06 daily comparison under the approved scope and omission rules. Check that actor-only evidence cannot authorize deletion and that other days are untouched.
- [x] 5.4 Run normal CLI, bootstrap and isolated repairs against disposable PostgreSQL using synthetic HTTP fixtures with production classification. Check individual outcomes, stored values, conflicts and unchanged replay without injecting a coverage verdict. Record residual risks and rollback. Keep #315 in draft if ordinary publication remains blocked.
- [x] 5.5 Repeat the commands in 3.1 and 3.2 plus focused squad and provider tests. Record results and any skipped checks before requesting review.

## Revised acceptance evidence

- The ordinary CLI regression initially returned exit 0 while the squad step was blocked and the seeded missing owner remained null. With the production coverage policy, the step now updates the owner and the next routine cycle reports unchanged participants, ownership and sales. Bootstrap, routine and isolated repairs use disposable PostgreSQL and synthetic transport responses. The ordinary path injects no coverage verdict.
- The 3.1 command passed 65 tests. `SKIP_DB=true npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/__tests__/module-boundaries.test.ts src/lib/sync/__tests__/pipeline-dry-run.test.ts src/lib/sync/__tests__/preflight.test.ts src/features/provider/server --maxWorkers=2` passed 123 more. No focused tests were skipped. All checks in 3.2 passed (1,258 architecture modules, 158 documentation notes and 20 OpenSpec items).
- Strong evidence controls for departures, destructive empty rosters and full market clearing remain synthetic. Current readers cannot independently prove these exceptional removals. Preserve the affected projections until evidence is available. Matching sizes cannot exclude equal-size substitutions. Global exit reporting remains a separate change.
- Rollback by suspending affected replacements and reverting the expanded projections and checks together. Retain the saved data. No schema or provider changes are needed.
