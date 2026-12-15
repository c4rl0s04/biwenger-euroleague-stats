# Tasks

## 1. Baseline

- [ ] 1.1 Run the CLI via npm using a synthetic conflict, blocked dependent and successful independent step. Capture status, output and stored rows. Repeat for routine, bootstrap and live. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Aggregate selected outcomes after independent work. Assert exit 2, no success banner, redacted causes and committed counts. Cover pending-only, no work, lock 75, hard failure 1 and isolated repairs.
- [ ] 2.2 Update the shared workflow and operator runbook. Test the job shell locally with stubbed exit codes and a failed preflight. Verify one CI notice on incomplete, preserved status and no retry.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/__tests__/manager.test.ts src/lib/sync/__tests__/reporter.test.ts src/lib/sync/__tests__/workflow-config.test.ts src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
