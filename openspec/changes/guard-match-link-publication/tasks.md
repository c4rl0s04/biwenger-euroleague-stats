# Tasks

## 1. Baseline

- [ ] 1.1 Use the match-linking CLI with disposable PostgreSQL. Change team A to C from a second session between comparison and commit. Assert the stale-link regression. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Capture season binding, mapping pairs and link claims. Test scope changes, removed codes, unrelated edits and an unchanged replay.
- [ ] 2.2 Revalidate protected inputs and publish atomically. Exercise both commit orders, a competing link, injected calendar failure, released locks and unchanged sporting fields.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true RUN_SYNC_LOCK_DB_TESTS=true npm run test:run -- src/lib/sync/modules/match-linking src/lib/sync/__tests__/advisory-lock.integration.test.ts src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
