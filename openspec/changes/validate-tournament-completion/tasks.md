# Tasks

## 1. Establish the baseline

- [ ] 1.1 Replay an active 5–missing fixture via the sync CLI with synthetic provider responses and inspect the saved status. Use stubbed provider traffic and a disposable local database only.

## 2. Implement and verify

- [ ] 2.1 Respect explicit tournament and fixture states and require sufficient evidence for inferred completion. Add table tests for explicit states, winner evidence, zero, absent scores and empty rounds. Verify precedence.
- [ ] 2.2 Persist partial and complete snapshots in disposable PostgreSQL and verify status and score preservation on replay.

## 3. Check the change

- [ ] 3.1 Run `npm run test:run -- <affected-test-paths>` with relevant disposable DB tests enabled, focused ESLint, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all` and `git diff --check`. Record outcomes and any skipped cases.
