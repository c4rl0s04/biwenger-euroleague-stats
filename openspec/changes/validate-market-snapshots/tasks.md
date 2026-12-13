# Tasks

## 1. Establish the baseline

- [ ] 1.1 Replay reversed synthetic sales via the sync CLI on a disposable day. Compare stored rows and document supported identity from contract and storage evidence. Use stubbed provider traffic and a disposable local database only.

## 2. Implement and verify

- [ ] 2.1 Validate daily listing identity before replacing the saved day. Test equivalent player shapes and mismatched sellers or prices in both orders. Assert the exact normalized rows or conflict.
- [ ] 2.2 Verify preservation of the target and neighboring days on rejection, then replay a valid snapshot twice and check write counts.

## 3. Check the change

- [ ] 3.1 Run `npm run test:run -- <affected-test-paths>` with relevant disposable DB tests enabled, focused ESLint, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all` and `git diff --check`. Record outcomes and any skipped cases.
