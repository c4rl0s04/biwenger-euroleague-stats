# Tasks

## 1. Baseline

- [x] 1.1 Run the sync CLI against disposable PostgreSQL and stubbed HTTP 200 failures. Seed two managers, player 88 owned by the second and one listing. Reproduce deactivation and listing loss before patching. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [x] 2.1 Validate scheduled responses before parsing nested rows. Test explicit error, failed status, mismatched scope, absent optional flags and valid empty sales.
- [x] 2.2 Exercise the users → squads dependency and the market writer. Assert zero invalid commits, unchanged owner and listing, no false coverage and a safe failure reason.

## 3. Verification

- [x] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-users src/lib/sync/modules/biwenger-market src/lib/sync/modules/biwenger-squads src/features/provider/server src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [x] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.

## Local verification

The first baseline pipeline test timed out. An unchanged rerun passed all 94 baseline tests. The new CLI regression returned two successful exits before the fix, leaving one active manager and no listing. Both now exit 1 and preserve both managers, ownership and the listing. The dependent roster step is blocked without certifying coverage.

All 110 tests in 3.1 and 47 additional module boundary, preflight and manager tests passed without skips. All checks in 3.2 passed. Provider responses were synthetic and PostgreSQL disposable. Remote CI is pending.

Successful partial responses remain in M5. If an undocumented response format blocks a valid import, pause affected replacements and preserve the last verified state until a sanitized fixture confirms compatibility.
