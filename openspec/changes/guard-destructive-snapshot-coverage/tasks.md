# Tasks

## 1. Baseline

- [ ] 1.1 Run the CLI with synthetic full, truncated and private observations through the actual adapters. Record which fields prove scope and terminal coverage. Treat unsupported proof as unknown. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Implement membership coverage and isolated repair checks. Test omission, verified departure and failure to certify opening rosters with only a partial baseline.
- [ ] 2.2 Guard market replacement on scope and coverage. Test verified empty sales, conflict replay, wrong league and 05:00 Madrid rollover in summer and winter.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-users src/lib/sync/modules/biwenger-market src/lib/sync/modules/initial-squads src/features/ownership src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
