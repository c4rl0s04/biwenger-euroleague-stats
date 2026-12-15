# Tasks

## 1. Baseline

- [ ] 1.1 Start from the reviewed #302 commit. Exercise the CLI and authenticated acceptance route with stubbed transport and two disposable PostgreSQL sessions. Record both commit orders, coverage, response fields and dispatch counts.
- [ ] 1.2 Trace every ownership writer and document the immediate-sale exception. Freeze existing behavior in a regression test.

## 2. Shared policy

- [ ] 2.1 Move ownership inputs and decisions behind the server-only feature. Test missing scope, nullable owners, changed versions and insufficient evidence without network access.
- [ ] 2.2 Route full imports through the guarded repository. Verify no transaction during fetch, unchanged replay, stale conflicts and initial-squad coverage.
- [ ] 2.3 Route seller confirmation through the same boundary. Test vanished offers, malformed reads, one dispatch, pending persistence, no invented buyer and private cache behavior. Verify both entry points and remove redundant writer dependencies.

## 3. Verification

- [ ] 3.1 Run focused tests with `RUN_SYNC_MODULE_DB_TESTS=true SKIP_DB=true npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts src/features/ownership src/features/market/commands src/app/api/market` and any new database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout gates.
