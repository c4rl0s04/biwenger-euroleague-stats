# Tasks

## 1. Baseline

- [ ] 1.1 Drive the authenticated offer route and squad CLI with stubbed provider traffic. Capture current request scopes, empty reply behavior and send counts. Record the route budget and freeze time around expiry. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [ ] 2.1 Add endpoint parsers and server-only exports. Exercise equivalent player IDs, missing collections, duplicate memberships and malformed replies in provider tests.
- [ ] 2.2 Bind the pilot to the verified season, league and actor. Test two interleaved accounts, a missing token, a frozen season and the independent scheduled reader.
- [ ] 2.3 Classify responses before synthetic wrapping and enforce the measured deadline. Test delayed reads, 429, negative bodies, timeout and one dispatch through the existing route without changing its envelope.

## 3. Verification

- [ ] 3.1 Run `npm run test:run -- src/features/provider/server src/features/market/commands src/lib/sync/modules/biwenger-squads src/app/api/market` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.
