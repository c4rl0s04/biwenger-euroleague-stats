# Tasks

## 1. Baseline

- [x] 1.1 Exercise the seller UI and authenticated route with synthetic timeout, delayed departure and delayed history. Count outbound commands across recovery and reload. Identify the existing private read path and its correlation limits. Use disposable local data and stub all provider requests.

## 2. Implementation and regression tests

- [x] 2.1 Build a read-only reconciliation decision using the scoped contracts. Test wrong actor, league, season, rejection, missing evidence and disappearance unrelated to the offer.
- [x] 2.2 Apply only the original guarded seller clear. Verify lost version, concurrent assignment, failed persistence and repeated reads with disposable PostgreSQL.
- [x] 2.3 Verify the private notice and refresh behavior in a focused browser test. Assert existing HTTP fields and codes, no public cache, no resend on reload and separate history status.

## 3. Verification

- [x] 3.1 Run `npm run test:run -- src/features/market/commands src/app/api/market src/features/lineup` including new tests and applicable disposable database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout restrictions.

## Local verification

All checks in 3.1 passed. The focused run included ownership, provider and disposable PostgreSQL pipeline coverage (288 tests). Documentation checks passed. Lineup browser checks passed on desktop and iPhone (five passed, five project-specific skips). Offer interactions were verified on desktop. Provider calls were synthetic. Recovery depends on the private account retaining the exact accepted offer. Missing evidence remains uncertain. M2.2 remains deferred. Remote CI is pending.
