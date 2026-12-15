# Tasks

## 1. Baseline

- [ ] 1.1 Replay fantasy game 8 through the sync CLI with both alias orders and sporting games 21 and 22. Capture observed codes and reasons before changing ranking. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Separate duplicate classification from candidate ranking. Test dates, missing evidence, team disagreement, equal ranks and reversed home and away.
- [ ] 2.2 Check existing and intra-batch claims before writing. Assert unchanged links on ambiguity, independent progress and stable reasons under permutation.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/match-linking src/lib/sync/__tests__/postponed-rounds.test.ts src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
