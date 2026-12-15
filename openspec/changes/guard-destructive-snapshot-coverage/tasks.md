# Tasks

## 1. Baseline

- [x] 1.1 Run the CLI with synthetic full, truncated and private observations through the actual adapters. Record which fields prove scope and terminal coverage. Treat unsupported proof as unknown. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [x] 2.1 Implement membership coverage and isolated repair checks. Test omission, verified departure and failure to certify opening rosters with only a partial baseline.
- [x] 2.2 Guard market replacement on scope and coverage. Test verified empty sales, conflict replay, wrong league and 05:00 Madrid rollover in summer and winter.

## 3. Verification

- [x] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-users src/lib/sync/modules/biwenger-market src/lib/sync/modules/initial-squads src/features/ownership src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [x] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.

## Verification evidence

- The original 51 tests passed. Before the guard, a successful truncated standings response, a private empty market and isolated squad repair left one of two managers active, no listing and no owner for player 88. The synthetic CLI now returns 2 for each blocked repair and retains all three projections.
- Neither scheduled endpoint documents terminal coverage. The request supplies the league, resolved season and Madrid trading day. Echoed identifiers can contradict scope but cannot prove traversal. Only a trusted adapter can provide verified scope. Positive controls inject that evidence separately from the synthetic HTTP body and exercise the real PostgreSQL writers.
- The focused command above passed 53 tests on disposable PostgreSQL. The squad, provider, module boundary and pipeline dry-run suites passed another 100 tests. No tests were skipped.
- Operational limitation: until authoritative coverage is documented, real membership departures, listing removals, full roster publication and new opening roster certification remain blocked. Additions and updates without omissions can proceed for otherwise compatible observations. Full-run exit reporting is tracked separately.
- Rollback: suspend the affected replacements before reverting. Retain the saved projections until an authoritative read is available. No schema migration, production operation or real provider request was performed.
- All static checks in 3.2 passed, including 1,257 architecture modules, 158 documentation notes and 20 OpenSpec items. Remote CI is pending.

## 4. Establish evidence before rollout

- [x] 4.1 Review R04, R03 and R06 against the client, public sources and existing CLI controls. Record the evidence limits in design.md. The focused investigation passed 71 tests including the disposable PostgreSQL reproduction.
- [ ] 4.2 Run a normal CLI cycle against disposable PostgreSQL with synthetic responses and no coverage overrides. Demonstrate the current blocked roster step and retained ownership despite matching manager identities.
- [ ] 4.3 Verify R04 membership scope, departure and return semantics and terminal coverage. Record a source and counterexample for each proposed rule.
- [ ] 4.4 Verify R03 identity and completeness for own, opponent, restricted and empty rosters. Show that a truncated roster cannot clear a player after R04 passes.
- [ ] 4.5 Verify R06 seller visibility, pagination and cycle boundaries for the configured league. Compare scheduled and private views, including the actor's own sales and a confirmed empty cycle.

## 5. Restore and verify routine publication

- [ ] 5.1 Implement only substantiated evidence rules per resource. Keep unresolved cases blocked and record which exact evidence is missing.
- [ ] 5.2 Run the normal CLI, bootstrap and isolated repairs with synthetic HTTP fixtures through production adapters. Check changed and unchanged replay, incomplete input, concurrent changes and opening coverage without mocking the coverage verdict.
- [ ] 5.3 Repeat the commands in 3.1 and 3.2 plus focused squad and provider tests. Record results, remaining risks and rollback. Keep the draft open if ordinary publication remains blocked.
