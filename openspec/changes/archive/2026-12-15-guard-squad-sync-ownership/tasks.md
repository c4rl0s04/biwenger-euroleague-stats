# Tasks

## 1. Baseline

- [x] 1.1 Pause a synthetic squad response through the actual sync CLI. Commit seller departure in another disposable PostgreSQL session. Reproduce stale replacement and false unchanged coverage, then reverse the order. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [x] 2.1 Capture the full baseline before retrieval. Test nullable owners, inserted rows, changed membership and season binding. Verify the provider call holds no database transaction.
- [x] 2.2 Unify the final guard for changed and unchanged snapshots. Verify conflicts, owner changes away and back, unchanged replay and downstream coverage with two database sessions.
- [x] 2.3 Verify that after a concurrent departure a separate CLI run retrieves the roster again and can publish reassignment against a stable baseline. Cross-restart ordering is deferred to M2.2 under ADR-0011.

## 3. Verification

- [x] 3.1 Run `npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.

## Verification evidence

The CLI originally returned success and restored a departed seller. It also certified an unchanged roster after two intervening ownership writes. Both scenarios now return incomplete (exit 2). A changed proposal also conflicts after an intervening version change. A stable replay preserves the row version.

Under ADR-0011 the revised 2.3 covers a fresh retrieval, without claiming protection from independently stale remote reads. The CLI test confirms a second run performs exactly one new provider read for its single manager and accepts reassignment. The original durable ordering requirement remains deferred in M2.2.

All 142 focused tests passed with stubbed traffic and disposable PostgreSQL, including module boundaries, guarded sync, ownership, market commands and HTTP contracts. The static and consistency checks in 3.1 and documentation validation passed. Full CI is required before integration.
