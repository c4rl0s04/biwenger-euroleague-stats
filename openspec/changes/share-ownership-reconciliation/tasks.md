# Tasks

## 1. Baseline

- [x] 1.1 Start from the reviewed #302 commit. Exercise the CLI and authenticated acceptance route with stubbed transport and two disposable PostgreSQL sessions. Record both commit orders, coverage, response fields and dispatch counts.
- [x] 1.2 Trace every ownership writer and document the immediate-sale exception. Freeze existing behavior in a regression test.

## 2. Shared policy

- [x] 2.1 Move ownership inputs and decisions behind the server-only feature. Test missing scope, nullable owners, changed versions and insufficient evidence without network access.
- [x] 2.2 Route full imports through the guarded repository. Verify no transaction during fetch, unchanged replay, stale conflicts and initial-squad coverage.
- [x] 2.3 Route seller confirmation through the same boundary. Test vanished offers, malformed reads, one dispatch, pending persistence, no invented buyer and private cache behavior. Verify both entry points and remove redundant writer dependencies.

## 3. Verification

- [x] 3.1 Run focused tests with `RUN_SYNC_MODULE_DB_TESTS=true SKIP_DB=true npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts src/features/ownership src/features/market/commands src/app/api/market` and any new database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout gates.

## Verification evidence

The #302 baseline passed 127 tests. The final focused run passed 143 tests, including the real seller repository racing the CLI on disposable PostgreSQL in both commit orders. The authenticated route exercised stubbed provider traffic, no-store responses and dispatch counts. Immediate sale still uses its separate market clear.

```sh
RUN_SYNC_MODULE_DB_TESTS=true SKIP_DB=true npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts src/features/ownership src/features/market/commands src/app/api/market src/lib/db/mutations/__tests__/users.test.ts src/features/lineup/logic/squad.test.ts src/features/lineup/server/__tests__/lineup-read.service.test.ts --maxWorkers=2
npm run test:e2e:local -- tests/e2e/lineup-ownership.spec.ts --project=desktop-1440 --project=iphone-13
```

Playwright passed three applicable tests. Desktop covered pending and withdrawn offers, including a single submission. iPhone 13 covered lineup analysis. Three opposite-device combinations were skipped by design. All static and consistency checks in 3.1 passed. Full CI remains pending. No live provider operations, schema changes or deployment. Keep release blocked until M2.2 verifies restart protection and compatible writers.
