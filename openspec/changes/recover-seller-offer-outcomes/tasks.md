# Tasks

## 1. Baseline

- [ ] 1.1 Exercise the seller UI and authenticated route with synthetic timeout, delayed departure and delayed history. Count outbound commands across recovery and reload. Identify the existing private read path and its correlation limits. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [ ] 2.1 Build a read-only reconciliation decision using the scoped contracts. Test wrong actor, league, season, rejection, missing evidence and disappearance unrelated to the offer.
- [ ] 2.2 Apply only the original guarded seller clear. Verify lost version, concurrent assignment, failed persistence and repeated reads with disposable PostgreSQL.
- [ ] 2.3 Verify the private notice and refresh behavior in a focused browser test. Assert existing HTTP fields and codes, no public cache, no resend on reload and separate history status.

## 3. Verification

- [ ] 3.1 Run `npm run test:run -- src/features/market/commands src/app/api/market src/features/lineup` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.
