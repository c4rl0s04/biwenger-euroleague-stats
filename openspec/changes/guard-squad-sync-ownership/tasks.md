# Tasks

## 1. Baseline

- [ ] 1.1 Pause a synthetic squad response through the actual sync CLI. Commit seller departure in another disposable PostgreSQL session. Reproduce stale replacement and false unchanged coverage, then reverse the order. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [ ] 2.1 Capture the full baseline before retrieval. Test nullable owners, inserted rows, changed membership and season binding. Verify the provider call holds no database transaction.
- [ ] 2.2 Unify the final guard for changed and unchanged snapshots. Verify conflicts, owner changes away and back, unchanged replay and downstream coverage with two database sessions.
- [ ] 2.3 Test contradictory replies across restart and record what proves recency. Keep conflicting replacement disabled without proof. Document the separate approval needed if persistent evidence is required.

## 3. Verification

- [ ] 3.1 Run `npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.
