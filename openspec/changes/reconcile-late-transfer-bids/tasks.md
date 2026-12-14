# Tasks

## 1. Establish the baseline

- [x] 1.1 Run absent then populated bid snapshots through the sync CLI on disposable PostgreSQL. Document identity and completeness evidence from the provider contract. Stop write work if unsupported. Use stubbed provider traffic and a disposable local database only.

## 2. Implement and verify

- [x] 2.1 Reconcile verified late bids for an existing transfer while preserving known history. Test missing, partial, equivalent and conflicting bid sets against an existing transfer. Verify only unambiguous additions are planned.
- [x] 2.2 Assert a single transfer, complete known bids and zero replay writes in PostgreSQL. Inject a failure midway and verify rollback.

## 3. Check the change

- [x] 3.1 Run `npm run test:run -- <affected-test-paths>` with relevant disposable DB tests enabled, focused ESLint, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all` and `git diff --check`. Record outcomes and any skipped cases.
