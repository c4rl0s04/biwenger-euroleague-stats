# Tasks

## 1. Baseline

- [ ] 1.1 Capture matching decisions through CLI preview and a forced game replay in disposable PostgreSQL. Include ambiguous surnames, team changes and existing code claims. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Extract pure identity policy and explicit caller constraints. Compare normalized decisions, conflicts and unresolved reasons before and after the extraction.
- [ ] 2.2 Migrate preview and game ingestion separately. Verify preview writes nothing, the writer rechecks mappings, replays repair missing rows and fantasy points survive.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/__tests__/official-mapping.test.ts src/lib/sync/modules/euroleague-master-data src/lib/sync/modules/euroleague-games src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
