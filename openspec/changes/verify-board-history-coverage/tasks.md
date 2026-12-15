# Tasks

## 1. Baseline

- [ ] 1.1 Drive bootstrap via the CLI with stubbed timestamps 100 and 300 around cutoff 200 in both orders. Check actual history coverage and opening roster state. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Validate page envelopes, ordering, progress and terminal evidence. Test equal dates, overlapping offsets, repeated pages, a budget stop and an interrupted scan.
- [ ] 2.2 Require ownership-relevant completeness before reconstruction. Test unresolved actors, seven-day windows, ambiguous predictions, verified end, payment rollback and idempotent bid replay.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-board src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
