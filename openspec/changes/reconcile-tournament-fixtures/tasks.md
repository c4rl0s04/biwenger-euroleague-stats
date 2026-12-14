# Tasks

## 1. Establish the baseline

- [x] 1.1 Replay one duplicated fixture with home scores 1 and 2 twice via the sync CLI against disposable PostgreSQL. Record the observed writes. Use stubbed provider traffic and a disposable local database only.

## 2. Implement and verify

- [x] 2.1 Resolve fixture identity before comparison and reject contradictory candidates atomically. Test normalized equality, phase boundaries and both orders of contradictory duplicates in preparation and comparison.
- [x] 2.2 Verify atomic rejection and replay twice in PostgreSQL. Assert unchanged standings, fixtures and unrelated tournaments.

## 3. Check the change

- [x] 3.1 Run `npm run test:run -- <affected-test-paths>` with relevant disposable DB tests enabled, focused ESLint, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all` and `git diff --check`. Record outcomes and any skipped cases.
