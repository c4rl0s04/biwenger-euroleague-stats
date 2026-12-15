# Tasks

## 1. Baseline

- [ ] 1.1 Record sanitized scheduled CLI and authenticated market route behavior using stubbed transport for the same day. Compare listing identity, permissions and exact request counts. Use synthetic fixtures only.

## 2. Implementation and regression tests

- [ ] 2.1 Extract common listing normalization behind provider/server. Test different response shapes, null sellers, zero prices, conflicting duplicate IDs and invalid envelopes.
- [ ] 2.2 Migrate both consumers independently. Compare previous and new projections. Check no-store, own listings, disabled paid counts, no sync commands and scoped day replacement.

## 3. Verification

- [ ] 3.1 Run `SKIP_DB=true RUN_SYNC_MODULE_DB_TESTS=true npm run test:run -- src/lib/sync/modules/biwenger-market src/features/provider/server src/features/market/live src/app/api/market src/lib/sync/__tests__/pipeline.integration.test.ts --maxWorkers=2` with local disposable PostgreSQL. Record results and any skipped checks.
- [ ] 3.2 Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record remaining risks and rollback instructions.
