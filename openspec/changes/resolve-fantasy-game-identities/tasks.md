# Tasks

## 1. Baseline

- [x] 1.1 Replay fantasy game 8 through the sync CLI with both alias orders and sporting games 21 and 22. Capture observed codes and reasons before changing ranking. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [x] 2.1 Separate duplicate classification from candidate ranking. Test dates, missing evidence, team disagreement, equal ranks and reversed home and away.
- [x] 2.2 Check existing and intra-batch claims before writing. Assert unchanged links on ambiguity, independent progress and stable reasons under permutation.

## 3. Verification

- [x] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/match-linking src/lib/sync/__tests__/postponed-rounds.test.ts src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [x] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.

## Replay and recovery

- Baseline passed 20 tests. The synthetic CLI replay then failed both new expectations. Assigning October 10 and 15 to sources 7001 and 7010 proposed game 21. Swapping the dates proposed 22. Both runs reported a conflict with stored link 901 and exited 0.
- After the change both orders report conflicting dates for fantasy game 8, preserve 901 and exit 0 with a pending match. Source IDs identify observations and carry no kickoff priority.
- More links can remain pending. All eligible rounds now finish planning before publication, so a retrieval failure can delay writes for the whole step. Concurrent publication remains in M7.
- If replay diverges, suspend disputed publication and revert the M6 commit before resuming verified rounds. Leave historical links untouched. No schema rollback is needed.
- The focused PostgreSQL run passed all 25 tests across four files. All checks in 3.2 passed. No planned checks were skipped.
