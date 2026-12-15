# Tasks

## 1. Baseline

- [ ] 1.1 Run the sync CLI against disposable PostgreSQL and stubbed HTTP 200 failures. Seed two managers, player 88 owned by the second and one listing. Reproduce deactivation and listing loss before patching. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Validate scheduled responses before parsing nested rows. Test explicit error, failed status, mismatched scope, absent optional flags and valid empty sales.
- [ ] 2.2 Exercise the users → squads dependency and the market writer. Assert zero invalid commits, unchanged owner and listing, no false coverage and a safe failure reason.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-users src/lib/sync/modules/biwenger-market src/lib/sync/modules/biwenger-squads src/features/provider/server src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
