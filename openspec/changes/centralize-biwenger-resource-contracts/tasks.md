# Tasks

## 1. Baseline

- [x] 1.1 Drive the authenticated offer route and squad CLI with stubbed provider traffic. Capture current request scopes, empty reply behavior and send counts. Record the route budget and freeze time around expiry. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [x] 2.1 Add endpoint parsers and server-only exports. Exercise equivalent player IDs, missing collections, duplicate memberships and malformed replies in provider tests.
- [x] 2.2 Bind the pilot to the verified season, league and actor. Test two interleaved accounts, a missing token, a frozen season and the independent scheduled reader.
- [x] 2.3 Classify responses before synthetic wrapping and enforce the measured deadline. Test delayed reads, 429, negative bodies, timeout and one dispatch through the existing route without changing its envelope.

## 3. Verification

- [x] 3.1 Run `npm run test:run -- src/features/provider/server src/features/market/commands src/lib/sync/modules/biwenger-squads src/app/api/market` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.

## Verification evidence

Four regression cases initially failed for empty replies, wrong league, duplicate membership and expired preflight. All 205 focused tests passed with stubbed traffic and disposable local database coverage.

```sh
RUN_SYNC_MODULE_DB_TESTS=true SKIP_DB=true npm run test:run -- src/features/provider/server src/features/market/commands src/lib/sync/modules/biwenger-squads src/app/api/market src/lib/sync/__tests__/pipeline.integration.test.ts src/features/accounts --maxWorkers=2
```

All static and consistency checks in 3.1 and `npm run docs:check` passed on Node 24.20.0 with Next.js 16.5.1. Full build and browser coverage remain with CI.

The application reserves five of its 20 seconds for departure checks. Controlled clocks verify the boundary. Production latency and live provider replies remain unverified. Do not retry uncertain submissions automatically. Ordering and durable recovery remain separate changes.
