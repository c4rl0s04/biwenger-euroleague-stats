# Tasks

## 1. Establish the baseline

- [ ] 1.1 Run initial-squads with stale coverage through the CLI against disposable data and capture the erroneous success. Use stubbed provider traffic and a disposable local database only.

## 2. Implement and verify

- [ ] 2.1 Expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts. Exercise prerequisite blocks and a conflicting write in manager tests. Assert preserved rows and accurate counts.
- [ ] 2.2 Verify wrapper exit codes, reporter output and independent full-run progress with focused integration tests.

## 3. Check the change

- [ ] 3.1 Run `npm run test:run -- <affected-test-paths>` with relevant disposable DB tests enabled, focused ESLint, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all` and `git diff --check`. Record outcomes and any skipped cases.
