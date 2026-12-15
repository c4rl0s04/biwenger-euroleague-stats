---
title: Architecture migration status
description: Evidence ledger for incremental domain and HTTP boundary migrations.
audience:
  - contributor
  - maintainer
  - agent
status: deprecated
---

# Architecture migration status

> Historical record. For current guidance, see the documentation index. Open work is tracked in
> [GitHub Issues](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues).

For current tasks and states, use the [master tracker](../migration/tracker.md); the
[migration overview](migration-overview.md) summarizes scope. This ledger preserves dated evidence,
including superseded pre-merge states. Do not treat historical checkpoints as active assignments.

## Seller pilot ownership — 2026-12-15

Branch `refactor/shared-ownership` includes the concurrency baseline from #302 at `0a156c04`.
Commit `62f9a47c` moved full publication and confirmed departures into [ownership](../../src/features/ownership/server.ts).
Commit `cc936be2` refreshes private offers on preflight validation errors. The market repository
retains immediate sale. See [ADR-0010](../decisions/0010-ownership-reconciliation.md) and
[issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207) for the original M2.2 plan. [ADR-0011](../decisions/0011-defer-departure-protection.md) defers it.

Focused `npm run test:run` passed 143 tests. `npm run test:e2e:local` passed the three applicable
lineup checks across iPhone 13 and desktop. Focused ESLint, `npm run typecheck` and
`npm run architecture:check` passed. Durable ordering is outside the current release gate.

## Presentation ownership closure — 2026-10-20

Branch `refactor/feature-ownership-closure`, based on main `f1555d42`, closes the live global
Lineup/Schedule presentation, raw mobile-record inference, unused compatibility paths and missing
entrypoint coverage. Reused competition presentation has a separate client-safe `ui.ts` contract;
feature-specific formatters and Season Review artifacts have explicit owners. See the
[closure receipt](../migration/reports/feature-presentation-ownership.md) for checks and limitations.
This is an implementation candidate pending integration and CI, not a new deployment acceptance.

## Domain ownership follow-up — 2026-09-27

Branch `refactor/domain-ownership`, based on main `4d9b2ba3`, closes global Lineup/bidding
helpers and Accounts password persistence dependencies. Competition calculations, player form
and the active-manager directory have explicit shared domain ownership and enforced public/server
contracts. See the [receipt](../migration/reports/domain-ownership-closure.md) for validation and
integration status. This follow-up is separate from ongoing UI adoption and precedes Task 27
acceptance of the eventual merged commit.

## Verified starting point — 2026-09-05

- Local and fetched remote main: `a9f0dc929fd08df5a35e2a690b4859762afa7ad8`.
- Matches and Team Profile are integrated. Vercel reports production deployment
  `dpl_4x574BXXGf882revQKAa9YVCMs8S` READY at the same main SHA.
- Players is unpublished at `5c546983` on `refactor/players-feature-architecture`.
- Slice 1: `fix/session-read-cache-policy`, based on the main SHA above.
- These are historical starting-point SHAs; the completed cache release is recorded below.

## Current Rounds/Standings release

See the [integration and release receipt](../migration/reports/rounds-standings-release.md)
for the authoritative source range, branch preservation audit, validation and release state.
The dated entries below retain historical evidence; they are not all current blockers.

## Domain ledger

Task 09 Home is verified and integrated into main at `fd424956`.
The [Home receipt](../migration/reports/task-09-home.md) records `/`, activity and landing APIs,
feature-owned composition, shared request-local Standings reads, 2,505 passing tests, and 190 browser cases across all viewports and visual baselines.

Task 10 Season Review data is verified and integrated into main at `c28481b2`.
The [Season Review data receipt](../migration/reports/task-10-season-review-data.md) records its calculation engines, raw queries, services, and boundary tests.

Task 11 Season Review screens is verified and integrated into main at `0b001b17`.
The [Season Review screens receipt](../migration/reports/task-11-season-review-screens.md) records presentation screens, page adapters, and boundary tests.

Task 12 Sensitive-operation inventory is verified and integrated into main at `b678cd14`.
The [Task 12 receipt](../migration/reports/task-12-sensitive-operation-inventory.md) records the comprehensive audit of 16 database writes, provider mutations, credential lifecycles, and AI operations, establishing the security gate for Tasks 13–21.

UI migration track: UI-01A (design tokens), UI-01T (semantic theming at `55765dfe`), and UI-01B (core primitives at `665fd1d7` via PR #44; see [UI-01B receipt](../migration/reports/ui-01b-core-primitives.md)) are integrated into main.

Task 08 News is verified and fast-forward integrated into local main at `69dfa07f`,
rebased onto `4929e035`. The [News receipt](../migration/reports/task-08-news.md) records its typed read
boundary, Matches query ownership, preserved public API policy, 2,470 tests and 27 browser cases.
GitHub publication accompanies the receipt; production deployment has not been verified.

Dashboard Task 06's baseline identified a pre-existing MapLibre attribution vulnerability.
The separately approved [security upgrade](../operations/maplibre-security-upgrade.md) records
the fix and acceptance evidence; it is not counted as Dashboard migration work.

Dashboard Task 06 data migration is verified and integrated into local main at `700b727b`; its
[receipt](../migration/reports/task-06-dashboard-data.md) records domain ownership, compatibility,
retained adapters and verification. Screen ownership remains Task 07.
Task 07 screen ownership is verified and integrated locally at `c4c55057`; the
[screen receipt](../migration/reports/task-07-dashboard-screens.md) records full verification,
2,437 tests, 18 passing browser cases, original visual references and conflict-free rebase onto `f47e2a65`.

Tournament read migration: C02 Tournament reads (catalogue, detail, sections, bracket and analytics)
are implemented, verified and integrated via PR #35. The
[C02 receipt](../migration/reports/c02-tournament-reads.md) records contracts and verification evidence.

Predictions read migration: C03 Predictions reads (overview, sections, calculations and queries)
are integrated via PR #36 at `f1ae88da`. The
[C03 receipt](../migration/reports/c03-prediction-reads.md) records contracts and verification evidence.

Playoffs read migration: C04 Playoffs reads (leaderboard, predictions, detail and screen services)
are integrated via PR #37 at `3c2a3ac8`. The
[C04 receipt](../migration/reports/c04-playoff-reads.md) records contracts and verification evidence.

Market public reads migration: C05 Market public reads (catalogue listings, transfers, duels, stats, analytics, sections, queries, mappers and services)
are integrated via PR #38. The
[C05 receipt](../migration/reports/c05-market-reads.md) records contracts and verification evidence.

Managers remaining reads migration: C06 Managers remaining reads (directory, captain stats, home/away performance, captain recommendations, and personalized alerts: manager-specific price-gain, price-loss and recent high-performance alerts)
are integrated via PR #39 at `1933e033`. The
[C06 receipt](../migration/reports/c06-manager-remaining-reads.md) records contracts and verification evidence.

| Domains                                                  | Status / next boundary                                                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Matches, Teams                                           | Integrated; official DTOs, server guards and transitive graph enforcement verified                                            |
| Players                                                  | Integrated; manager adapter removed in the read-foundations release                                                           |
| Rounds                                                   | Calendar and historical read experience implemented; see current release receipt                                              |
| Managers                                                 | Profile and remaining reads integrated via PR #39; private operations and adapter retirement remain                           |
| Standings                                                | Complete Standings read slice implemented; see current release receipt                                                        |
| Tournaments                                              | Complete read experience integrated; catalogue, details, bracket and analytics feature-owned                                  |
| Predictions                                              | Read experience integrated via PR #36; ingestion/commands separately scoped                                                   |
| Playoffs                                                 | Read experience integrated via PR #37; final verification closure remains                                                     |
| Schedule                                                 | Task 04 integrated/deployed at `6aa275b6`; Assistant adapter and lineup command deliberately retained                         |
| Market public reads                                      | Complete public read experience integrated via PR #38                                                                         |
| Compare                                                  | Task 05 integrated/pushed at `8bc0af22`; full/lite services and screens owned; Assistant adapter retained                     |
| Dashboard                                                | Task 06 data integrated at `700b727b`; Task 07 screens integrated at `c4c55057`; full verification and 18 browser checks pass |
| News                                                     | Task 08 integrated at `69dfa07f`; shared ticker and feed reads owned; ingestion in Task 22                                    |
| Home                                                     | Task 09 integrated at `fd424956`; activity, summary and landing reads owned; shell pass in Task 23                            |
| Search                                                   | Search reads released; shell/search interactions remain in Task 23                                                            |
| Season Review                                            | Tasks 10 & 11 integrated at `c28481b2` and `0b001b17`; calculation engines and presentation screens owned                     |
| Sensitive Operations Inventory                           | Task 12 integrated at `b678cd14`; security gate established for Tasks 13–21                                                   |
| Provider boundaries                                      | Task 13 planned; next active domain milestone                                                                                 |
| Hoopgrid                                                 | Security gate: challenge creation in GET and mixed private response (Task 19)                                                 |
| Lineup, Market operations                                | Provider-operation security gates (Tasks 14–17)                                                                               |
| Accounts, Settings                                       | Authentication, linking, and encrypted credential boundary review (Task 18)                                                   |
| Assistant                                                | Privacy and provider review before structural migration (Task 20)                                                             |
| UI Foundation & Primitives                               | UI-00, UI-01A, UI-01T (`55765dfe`), and UI-01B (`665fd1d7`, PR #44) integrated; UI-01C next                                   |
| Shell, shared UI                                         | Structural ownership pass after domains; no redesign (Tasks 23–24)                                                            |
| Login protocol, PWA utility routes, framework boundaries | Infrastructure; no artificial feature required                                                                                |

## HTTP contracts and compatibility

No routes are renamed in Slice 1. All seven session-fallback success responses
must become `private, no-store, max-age=0, must-revalidate`, including explicit-ID
requests. Identity precedence, malformed-input quirks and envelopes stay unchanged.

| Current route                             | Proposed canonical resource (not implemented) | Owner                |
| ----------------------------------------- | --------------------------------------------- | -------------------- |
| `/api/player/rounds?userId=X`             | `/api/managers/X/rounds`                      | Managers / Rounds    |
| `/api/player/stats?userId=X`              | `/api/managers/X/stats`                       | Managers             |
| `/api/player/squad?userId=X`              | `/api/managers/X/squad`                       | Managers             |
| `/api/dashboard/captain-stats?userId=X`   | `/api/managers/X/captain-stats`               | Managers / Rounds    |
| `/api/dashboard/captain-suggest?userId=X` | `/api/managers/X/captain-recommendations`     | Managers preparation |
| `/api/dashboard/home-away?userId=X`       | `/api/managers/X/home-away-stats`             | Managers             |
| `/api/dashboard/leader-gap?userId=X`      | `/api/standings/managers/X/leader-gap`        | Standings            |
| `/api/team/X`                             | `/api/teams/X`                                | Teams                |
| `/api/player/streaks`                     | `/api/players/streaks`                        | Players              |
| `/api/users`                              | `/api/managers`                               | Managers             |

Other routes retain their current names; the existing API inventory is in
[Internal API](../reference/internal-api.md). Canonical aliases require demonstrated
consumers or architectural benefit. Legacy routes remain tested adapters; removal
requires approval or reliable usage evidence. No alias has been added by this objective.

## Dependency decisions

- Teams consumes Matches through its server contract.
- Player Profile consumes Team metrics/upcoming-match contracts.
- Player catalogue/form must not depend on Player Profile orchestration: this
  prevents a Team roster / Player Profile cycle.
- Rounds owns current/next/last fantasy-round policy; Matches owns games.
- Managers owns squads; Lineup must retain its existing HTTP contract while the
  legacy Players manager adapter is replaced.
- Dashboard, Home, Compare and Schedule services compose owning domain contracts, not SQL.
  Home's unique unified activity projection remains in its own query layer to preserve cross-domain
  ordering and cursor pagination; it is not split into independently paginated feature reads.
- Credentials, authentication and synchronization remain protected infrastructure.

## Validation and repository health

- Clean main and Players worktrees confirmed before implementation.
- Fresh dependency install used `npm ci --ignore-scripts --no-audit --no-fund`.
- Baseline schema metadata audit: passed, 38 source/snapshot tables, no drift.
- Baseline `npx drizzle-kit check`: passed; no database connection or migration.
- Baseline typecheck, lint, tests and database-disabled production build: passed.
- Slice 1 validation on 2026-09-06: typecheck passed; focused API tests passed
  (162 tests); full suite passed (678 tests, one existing skip); lint passed with
  the same 29 image warnings; `SKIP_DB=true npm run build` passed. Missing provider
  environment warnings and Node DEP0205 were also present in the baseline.
- Schema metadata audit and Drizzle check passed again (38 tables, no drift).
- Production dependency audit reported zero vulnerabilities; `git diff --check`
  and formatting checks on the new test and ledger passed.
- New regression matrix: 140 tests using real route handlers, identity resolver
  and response helpers. Before the correction, 70 failed on public success headers;
  after the correction all passed. Authentication and data reads are mocked.
- Baseline `npm run docs:check`: fails on two stale Team source links in
  `docs/product/players-and-teams.md`.
- Existing main CI run `33683750294`: documentation failure and formatting debt
  in 60 files. Repair separately; do not mix mass formatting with domain work.
- Formatting cleanup explicitly approved on 2026-09-06 and completed in four
  separate commits: `c0a53c79` route adapters, `9c342593` mobile screens,
  `5dd6994a` shared presentation/helpers, `450ee236` Matches. All 60 files match
  Prettier output from their original source. Normalized emitted JavaScript is
  identical in 59 files; the remaining Lineup change only splits the save-button
  label into adjacent text children with identical text. No CI checks were changed.
- Formatting-only validation: typecheck, lint (29 existing warnings), production
  build, schema metadata, Drizzle and diff checks passed. An overloaded concurrent
  test run failed with timeouts and a subsequent assertion failure; an isolated
  full run with two workers passed all 538 tests (one existing skip). No timeout
  configuration or tests were changed.
- The separate Team documentation-link correction was rebased as `b97ef625`.
  Maintenance and cache branches rebased without conflicts; Players remains untouched.
- Combined branch: the default-worker full suite passed 678 tests (one existing
  skip); docs check passed all 49 notes; typecheck, production dependency audit
  (zero findings), schema metadata and Drizzle checks passed again.

## Next gate

Slice 1 completed at `376814b6b2ff550cad9f298fa3e405d250458344`: Vercel
`dpl_J82oACGcjZUTHGs4SzJ1Zc3qyR23` READY, matching main; GitHub CI
`34026360593` passed. All seven endpoint success/anonymous/invalid-ID smoke
checks preserved envelopes and exact private/no-store headers. Protected routes
redirected normally; deployment-scoped error/fatal and 5xx queries found no logs.

Players rebase mapping:

- `5ba86e43` → `0d8d859f` (feature boundary).
- `0a2d5fb8` → `77197963` (boundary/contract tests).
- `5c546983` → `9162c3d8` (obsolete component removal).

Straightforward conflicts retained Players services with private HTTP responses
and removed the obsolete mobile screen after consumer checks. The 140-case
session-cache matrix now mocks the deliberate Players service contract.

Compatibility review corrected legacy profile aggregate nulls/decimal strings,
nullable match stats, date serialization and streak count strings. HTTP services
produce explicit allowlisted projections; UI services keep normalized models.
No URL or ID-validation semantics changed. Manager reads still delegate to the
legacy user service until the Managers slice; no duplicate manager queries were added.

Players validation so far: typecheck passed; 179 focused tests passed; full suite
707 passed, one existing skip; documentation/formatting passed; lint passed with
25 existing image warnings; schema metadata/Drizzle passed (38 tables, no drift);
production dependency audit zero findings. Production build passed with baseline
environment/Node warnings. A public production Player profile was replayed through
the new mappers in memory: no JSON value/field differences. This confirmed that
the existing HTTP `profile_url` field must be retained despite its absence from
the local schema declaration; no schema was changed.

Players released at `7712910f08c5d02c485f44c2f22895a42be7469c` by clean
fast-forward and main push. Vercel `dpl_BofXVYwjBW9wWCMfbFoqyoqpoqgi` is READY
on the matching SHA and production alias; GitHub CI `34052043965` passed.
Public profile and streak responses matched the pre-release canonical JSON hashes
exactly. Team and player APIs returned 200; protected Players/Teams/Matches/Dashboard
routes retained login redirects. All seven session-dependent APIs retained exact
private/no-store headers for successful, anonymous and invalid-ID reads. The
deployment-scoped log sample had no error/fatal or 5xx entries and no sensitive-value
patterns. Authenticated desktop/mobile visual verification remains manual.

Reference refinement starts with entrypoint separation: four Players pages now
import screens from the existing client-safe public contract and services from
the server contract. Redundant presentation re-exports are removed from Players
server.ts. AST-based tests guard the three reference server barrels and all four
page import contracts. Baseline: typecheck and 209 focused tests passed. This
bounded sub-slice does not claim complete transitive import-graph enforcement;
independent DTO review, allowlisting and graph enforcement remain next, before
the Rounds foundation.

Entrypoint validation: typecheck passed, 216 focused tests passed and the full
suite passed 714 tests with one existing skip. Lint passed with the same 25 image
warnings after correcting a reserved variable name in the new test. Production
build, documentation check (49 notes), schema metadata (38 tables), Drizzle check
and diff whitespace check passed. AST comparison confirmed all four pages retain
identical non-import logic. No HTTP, database, authentication or component
implementation changed. Released at `22df97bea2a273b159a1e4a65e41ef799cddd33c`:
Vercel `dpl_Apz67RgRqfHt6QXeNn17XKBWnxtu` READY with matching production alias;
CI `34052587483` passed. Public profile/streak JSON hashes still matched baseline,
protected redirects and private cache responses passed, and deployment-scoped
logs contained no error/fatal or 5xx entries or sampled sensitive-value patterns.

## Official-game DTO refinement

Branch `refactor/official-game-contracts` isolates the Matches official-game read
projection. `/api/matches/[id]/play-by-play` and `/api/matches/[id]/shots` retain
their existing routes, filter validation, envelopes, ordering, nulls, snake-case
item fields and error behavior. The query SQL and bound parameters are unchanged.
Public DTOs no longer derive from query return types. An explicit mapper allowlists
every selected field and serializes dates using the same JSON representation as
the previous HTTP response. Query and service modules now have server-only guards.

Access remains public statistical reads selected by URL ID/filters, without
session fallback. Freshness remains 15 seconds live / 3600 finalized, with the
existing 60-second stale-while-revalidate window and private/no-store errors.
No persistent cache or new endpoint is introduced. Synthetic contract tests run
real routes/services/mappers and inject extra fields at the envelope, match and
item levels to verify exclusion. No provider or database operations are performed
by tests. Baseline: typecheck and 16 focused tests passed. After changes: typecheck,
29 focused tests, full suite (727 passed, one existing skip), schema metadata
(38 tables), Drizzle and production dependency audit (zero findings) passed.
Lint passed with 25 existing image warnings; production build passed with known
local-environment/Node warnings. Docs check passed all 49 notes; diff check passed.
Read-only production probes established 400/404 baselines; no safely identified
populated official match was available for a live payload comparison. Successful
payload compatibility is covered by synthetic full-chain tests. Release verification
completed at `48b0bcbb5df8b7f466361376c969463b51e9bc18`: Vercel
`dpl_4q8NZnQwDGdCLxKt6cuP6zGJYAnH` READY on the matching production alias;
GitHub CI `34053450150` passed. Safe HTTP checks retained login redirects,
public read availability and private error/session-read headers. Scoped logs
contained no error/fatal or 5xx entries and no sampled sensitive-value patterns.

## Import-graph enforcement

`chore/feature-graph` adds a test-only TypeScript AST analyzer. The ordinary full
test suite now checks all feature public entrypoints and feature Client Components
through transitive local runtime imports. It follows aliases, relative imports,
re-exports, literal dynamic imports and CommonJS requires, distinguishing type-only
edges. Unresolved/computed client imports fail rather than silently escaping checks.
Tests reject foreign feature deep imports (including type-only imports), server
module/package reachability from client-safe roots, and feature dependency cycles
including edges mediated by legacy/shared modules. No application code is imported
or executed by this analyzer.

Scope is local source under `src`, excluding tests. External package internals are
not traversed; framework builds remain required. Known server paths/packages are
classified conservatively. This is not a proof about arbitrary generated code or
third-party package behavior. Seven synthetic graph cases validate the detector,
and the repository graph is checked separately. Baseline typecheck and 78 feature
tests passed. No application behavior, schema, dependency or configuration changed.
Validation passed: typecheck, 86 focused tests, full suite (735 passed, one existing
skip), lint (25 existing warnings), production build (known local environment/Node
warnings), docs (49 notes), schema metadata (38 tables), Drizzle, production audit
(zero findings) and diff check. The analyzer uses ES5-target-compatible collection
iteration without changing compiler configuration. Released at
`3a4fcc9794d05036ab2f87b7ae364c770877f11c`: Vercel
`dpl_tzn5Zo9KNtXP7wXjwWZxWK8NuAex` READY with matching production alias,
GitHub CI `34053863757` passed, read-only smoke checks passed, and scoped logs
had no error/fatal or 5xx entries or sampled sensitive-value patterns.

## Explicit feature server guards

`refactor/feature-server-guards` adds side-effect `server-only` imports to the
six remaining unguarded query/service modules in Matches, Teams and Players.
All ten current query/service modules are now covered by an AST guard test.
Local unit tests mock the marker only where they import these services directly;
application guards and the source import-graph tests are not weakened. Consumer
inspection found no CLI imports of these internal modules. Pure mappers and types
remain usable without privileged-module side effects. No queries, payloads,
validation, cache policy, UI or provider behavior changed.

Baseline: typecheck and 86 focused tests passed. After changes: typecheck and 97
focused tests passed; lint retained 25 existing warnings; schema metadata (38
tables), Drizzle and production dependency audit (zero findings) passed. A full
suite run concurrent with lint timed out in the graph scan while 745 tests passed;
an isolated default-worker rerun passed all 746 tests (one existing skip) without
changing any timeout or assertion. Production build, docs (49 notes), and diff
check passed. Released at `4cf8446d91eb28dce01786e1d9f40af6b336b173`:
Vercel `dpl_D8BpL3rVvvxcGb9h7pWze5deWB1b` READY on the matching production alias;
GitHub CI `34062607177` passed. Login/session, protected redirects, public reads
and private session-dependent cache headers passed smoke checks. Deployment-scoped
logs had no error/fatal or 5xx entries and no sampled sensitive-value patterns.
The full migration objective remains incomplete. Protected pages, credentials,
fallback configuration, database schema and provider operations are unchanged.

## Round calendar foundation

`refactor/round-calendar` introduces `src/features/rounds` for current/next/last
round chronology only. Its five-field season-scoped projection is distinct from
the richer Matches game/schedule query: Rounds owns round grouping and selection,
while Matches consumes the deliberate Rounds server policy contract. There is no
reverse dependency. The existing shared Drizzle singleton moves unchanged into
`src/lib/db/connection.ts` so new queries do not depend on the legacy query barrel.
The old database index re-exports that same singleton; pool configuration is unchanged.

The feature contains independent serializable calendar models, an allowlisting
date mapper, pure selection policy, a server-only query and an injected service.
Each call resolves the existing season, captures time before querying and rereads
the database. No request memoization or persistent cache is added. This is public
competition chronology without identity input; caller authentication and HTTP
headers are unchanged. No route, section or ID validation is changed, and no new
endpoint is introduced. The policy enum is trusted internal input, not a new
external validation boundary. Unknown runtime policy values still return null.

Legacy `getCurrentRoundState`, `getLastCompletedRound`, `getLastCompletedRoundId`
and `resolveRoundIdByPolicy` remain adapters in the old rounds query module.
They preserve snake_case fields, Date objects for server callers and identical
JSON serialization. This temporary Date projection is not the new feature model.
Home, Dashboard, Schedule, Rounds, Tournaments and Assistant keep their existing
call sites. Postponed/past unfinished matches, null groups/dates, first-match names,
zero-ID truthiness, preseason defaults and the second completed-round snapshot
remain deliberate compatibility behavior rather than opportunistic fixes.

`getRoundDetails`, `getAllRounds`, history, rankings, lineup calculations and all
presentation remain untouched. This is not the complete Rounds migration.
Baseline: typecheck and 107 focused tests passed. New tests cover query projection,
season/order, mapping, policy edge cases, service ordering/freshness/errors and
real-service legacy response compatibility. Typecheck and 62 focused Rounds,
Matches and architecture tests passed. The default-worker full suite had 761
passes and the known five-second graph timeout; a two-worker rerun passed all
762 tests with one existing skip. No timeout or assertion changed. An additional
in-memory comparison of 1,000 deterministic chronological fixtures against the
original committed algorithm produced identical serialized results.

Lint passed with the same 25 image warnings; the database-disabled production
build passed with baseline missing-provider-environment and Node warnings. Docs
check passed all 49 notes; schema metadata (38 tables), Drizzle, production audit
(zero findings), formatting and diff checks passed. No production database was
used for validation. Released at `e3919a4dc8d80483ec002ccb0471ef73064b5372`:
Vercel `dpl_PdbmWB33c5kZHLm2jd6hvNLXZC4d` READY with matching production alias;
GitHub CI `34063449939` passed. Landing stats, next-round and rounds-list responses
matched pre-release hashes. Protected redirects and private session-read headers
passed; scoped logs had no error/fatal or 5xx entries or sampled sensitive patterns.
The next planned domain is Manager Profile and squad reads, retaining Lineup's
existing HTTP contract and separating fantasy manager identity from accounts.

## Architecture-check reconciliation

`chore/architecture-reconciliation` starts from the independent workflow merge
`1cf5cfd8`. Baseline typecheck and 24 focused tests passed, while the newly merged
architecture checker reported three findings. The obsolete Matches-to-database
exception is removed. One exact, documented Players-to-legacy-manager-service
exception preserves the already approved temporary read adapter until Managers
owns its contracts; it does not permit other legacy imports. Rounds now delegates
season resolution through a server-only query adapter because the shared helper
performs a database existence check. Season validation, call order, uncached
freshness, errors and HTTP behavior are unchanged. No shared season helper or
checker implementation is modified.

Regression tests reject sibling legacy imports, reject obsolete exceptions and
enforce season persistence through queries. Query tests preserve no-argument
default-season resolution, repeated reads and error identity. Architecture check
passes (693 modules, seven protected entrypoints), and all 50 focused tests pass.
`npm run verify` passed on pinned Node 24.20.0: skills, architecture, docs (52 notes),
typecheck, all 784 tests (one existing skip), lint (25 existing image warnings),
database-disabled production build, schema metadata (38 tables), Drizzle and diff
check. The build retained expected missing-provider-environment warnings. Production
dependency audit reported zero findings. No presentation moved; local browser
screenshots were not rerun. Released at `832b4c754c7f89063c5c088289ceaa239155a91b`:
Vercel `dpl_8eHSSXgis87pPfueYmGDu6jbkfhP` READY on the matching production alias;
GitHub CI `34065393437` passed, including browser contracts and visual regression. Public
reads, login redirects and private session-read headers passed production smoke
checks; scoped logs showed no error/fatal or 5xx entries or sensitive-value patterns.
No UI or Managers work was part of that maintenance slice.

## Parallel read-foundations batch

The user approved parallel implementation with controlled batched integration.
Base: `832b4c75`. Three isolated worktrees own Managers reads, base Standings reads,
and Search reads; `refactor/read-foundations-batch` owns cross-feature review,
architecture policy registration, this ledger and the combined release gate.
Feature agents commit locally and do not push, merge or deploy independently.
Detailed scope notes: [Managers reads](managers-read-migration.md) and
[Standings foundation](standings-read-foundation.md).
Focused tests run during development; full verification and deployment run on the
combined candidate after sequential integration. Heavy builds are coordinated to
avoid local resource contention, not skipped or weakened.

Scope is deliberately bounded: Managers squad/statistics/recent rounds before
profile composition; base Standings before performance/draft analytics; Search
read contracts without changing shell or Hoopgrid interactions. Managers consumes
Standings and Players through deliberate contracts. Existing manager-shaped
`/api/player/*` URLs remain HTTP compatibility adapters and will point directly
to Managers, avoiding a Players/Managers dependency cycle. No aliases are needed.

No application redesign, security-sensitive mutations, credential behavior,
dependencies, database schemas or production configuration are included. Preserve
all existing cache, input quirks, field types, envelopes and error behavior.
The batch is in progress, not yet validated or released. Manager Profile screens,
Standings analytics and the remainder of the migration are not claimed complete.

The three branches rebased conflict-free and fast-forwarded into the integration
candidate: Standings `d83df01` → `eb12e4dc`, Managers `6fdfa8a` → `8aedb1c3`,
Search `02fe90f` / `5971328` → `4f81d4e1` / `251175d8`.
Preparation commit `8a027c53` changes only two database singleton imports and adds
regression tests, avoiding cycles through legacy domain barrels. Query logic is unchanged.

The candidate now registers 15 framework entrypoints (previously seven). The
obsolete Players-to-manager-service exception is removed. Registering the three
session-fallback manager APIs exposes existing authentication persistence paths:
18 exact route/source/target exceptions cover only `auth.js` and the credential
repository's Drizzle/index/schema imports. Every exception has a reason and an
Accounts/credential security-gate removal condition. No authentication code or
checker implementation changes. Negative tests ensure another helper, route or
obsolete edge cannot use these allowances. This is documented infrastructure debt,
not permission for manager queries outside their feature boundary.

Managers has independent allowlisted models and owns the three retained
`/api/player/{rounds,stats,squad}` handlers. Legacy server adapters retain Profile,
Dashboard, Assistant and Lineup consumers. Players exposes recent scores through
its server contract over the single existing player-form query; that legacy query
remains until its analytics consumers migrate. Standings owns full/simple rankings,
league overview and value ranking; its three API handlers and base page call
services directly. Existing Standings query/service names remain adapters for
unmigrated analytics/composition. Search owns validation, three sequential queries,
mapping and service; its API and old query/service exports reuse one implementation.
SearchDropdown, CommandPalette and HoopgridSearch keep their existing API calls.

All legacy ID/sort/search quirks, numeric strings/nulls, ordering, response fields,
cache TTLs and private/no-store manager responses remain intentional compatibility
contracts. No new routes or aliases, persistent cache, screen moves or UI changes.
Combined focused validation passed 245 tests, including the 140-case session cache
matrix; architecture check passed 718 modules and all 15 protected entrypoints.
Independent cross-review found no Standings/Search compatibility blocker. Complete
verification and release results follow when available; the candidate is not yet released.

Combined verification initially caught two missing documentation navigation links
and a transitive Teams-to-Managers cycle through the legacy Team query's database
barrel. The notes are linked above; that helper now imports the same `pgClient`
from `connection.ts`, with a third connection-import regression case. No SQL or
checker assertion was changed to hide the cycle. Independent cross-review confirmed
the correction and found no Managers compatibility blocker.

Final `npm run verify` passed on pinned Node 24.20.0: skills, architecture (718
modules, 15 entrypoints), docs (54 notes), typecheck, full suite (902 passed, one
existing skip), lint (25 existing image warnings), database-disabled production
build, schema metadata (38 tables, no drift), Drizzle and diff check. Focused graph
and Teams regression rerun passed 63 tests. Build warnings were limited to baseline
missing provider configuration; no production environment was loaded. Production
dependency audit reported zero findings. Presentation is unchanged; CI browser
verification and safe production HTTP/log checks remain release gates.

Release note: `d12456ea` was pushed after the full verification passed, but an
additional committed-range whitespace check detected inherited trailing spaces
inside extracted SQL templates. The coordinator's command sequence incorrectly
continued after that nonzero check. A scoped follow-up removes only trailing SQL
whitespace in four new query files; `git diff --ignore-space-at-eol --exit-code`
confirms no other query change. The committed-range check is now explicitly part
of the final release review. SQL templates were byte-identical at extraction;
the follow-up changes whitespace only. Deployment/CI and smoke verification must
target the final follow-up SHA, not the first push.

## Read-foundations release receipt

Main and origin/main are `881e4818c24efafac69e0732e992464ff09ecd68` after clean
fast-forward integration and ordinary pushes. Vercel deployment
`dpl_GAv8GErYtAMe5wGzLVryL761US2z` is READY at the matching SHA and production alias.
The whitespace-only follow-up passed 245 focused tests, formatting, scoped lint and
the committed-range whitespace check. It changes no SQL tokens or bound parameters.

All nine sampled canonical response hashes matched their pre-release baselines:
three manager endpoints, full/sorted standings, overview, value ranking, and two
Search cases. Additional populated-manager reads returned statistics, 21 squad
players and 45 rounds with exact private/no-store headers. Login and session
endpoints responded normally; protected routes retained login redirects. Anonymous,
invalid and null/undefined-fallback manager requests retained private 400 responses.
A valid Team read returned 200; not-found Team/Player/official-Match reads retained
private 404 responses. Deployment-scoped error/fatal and 5xx log queries returned
no entries; sampled logs and responses contained no sensitive-value patterns.
These are bounded observations, not proof about all future requests or logs.

GitHub CI `34068722840` passed on the final SHA: Test & Build, Format Check,
and Browser contracts and visual regression all succeeded. This post-deployment
receipt is retained as a documentation-only follow-up on the batch branch for the
next integration; no extra production deployment is needed solely to record its ID.

No authenticated production visual review was performed. No presentation moved,
and no schema, dependency, environment, credential, fallback or provider-operation
configuration changed. The primary and all three task worktrees are clean.

Next parallel batch: Tournament core/manager participation, Manager top contributors,
and Standings all-play-all reads. These provide the remaining data contracts for
a subsequent Manager Profile desktop/mobile composition migration. Preserve existing
tournament JSON/ID matching and statistical formulas; no next slice has started yet.

## Manager Profile dependency batch

`refactor/profile-dependencies-batch` starts from fetched production `881e4818`.
Primary main was clean; three new sibling worktrees isolate Tournament read core,
Manager contributors and Standings head-to-head. The prior documentation receipt
is included unchanged. No prior mobile worktree or unrelated changes are modified.
Baseline typecheck, architecture (718 modules, 15 protected entrypoints) and 127
focused tests passed on pinned Node 24.20.0. Production dependency audit is clean.

Managers now owns the historical contributor projection through
`getManagerContributorsData`. Its one query retains season binding, captain doubling,
bench/base-point and games-count rules, unlimited descending ordering, nulls and
parseInt-or-zero conversions. The old query name and user service remain adapters
for desktop/mobile Profile and Assistant. No dedicated HTTP endpoint is added.

Standings owns `fetchAllPlayAllStats`, its sequential queries and virtual league
calculation. The same shared in-memory key `advanced:all-play-all:<season>` and
900-second TTL remain. Raw computed percentages (including NaN) are cached and
sorted before allowlisting; the feature returns null for non-finite percentages,
while the legacy server adapter restores NaN. JSON responses are unchanged. Season
resolution errors still propagate; caught query failures still log and cache an
empty array. Bidirectional legacy/feature cache-hit tests prevent duplicate reads.
Only the all-play-all import changes in the advanced HTTP dispatcher; the other
12 branches and their headers/statuses remain tested legacy behavior. The mixed
handler is not falsely registered as fully migrated; no checker exception is added.

Tournaments extraction covers the five core reads and manager participation, not
global analytics or screen composition. Explicit row allowlists include the formerly
undeclared `season_id` and fixture phase fields. Number/string-zero ID quirks, SQL
substring participation matching, UNION ALL ordering, strict playoff participant
comparison, invalid JSON errors and caught partial-statistics behavior are preserved.
Historical JSON documents remain a deliberate compatibility projection, including
malformed/prototype-key phase behavior; they are not claimed as a fully normalized
presentation model. A type-only legacy detail adapter retains the old non-null-name
typing for one existing mobile caller, while the feature model correctly allows null.
The adapter does not coerce runtime data or change UI props.

Independent source reviews found no contributor, head-to-head or Tournament
compatibility blocker. SQL comparisons preserve all tokens; extracted templates
are checked for trailing whitespace across the entire committed change range.
No screens, URLs, auth, credentials, fallback, schema, dependencies or production
configuration change. Complete combined verification and deployment are pending.

Combined implementation validation passed on Node 24.20.0: `npm run verify`
completed skills, architecture (738 modules, 15 protected entrypoints), docs (55
notes), typecheck, full suite (988 passed, one existing skip), lint (25 existing
image warnings), database-disabled production build, schema metadata (38 tables,
no drift), Drizzle check and diff check. Build warnings only reported the expected
absent provider configuration. The explicit full-range `git diff --check 881e4818`
also passed. No application environment files were loaded or database migrations
applied. Production dependency audit reported zero vulnerabilities.

Original-to-rebased commits: contributors `7503e4a` → `07037d56`; head-to-head
`9301573a` → `d35451ed`; Tournaments `0c2d154` / `79292c4` → `b75fc8a2` /
`40e77f66`. All rebases and sequential fast-forwards were conflict-free. Before
release, production all-play-all returned seven rows; canonical response hashes
were captured without storing payloads for post-release comparison. Production
deployment and CI/browser verification remain pending at this validation checkpoint.

## Manager Profile dependencies release receipt

Released by clean fast-forward and ordinary main push at
`084bd9fead90202544e8d592132b95c273ad0c2a`. Vercel deployment
`dpl_2TkzmnuMpCsy3aaE7ttg1JPVqdmT` is READY at the same SHA and production alias
(`advanced-euroleague-biwenger-stats-f0pv96jc9.vercel.app`). Main and all three
implementation worktrees are clean; all feature commits are integrated.

GitHub Actions run `34098109510` completed successfully: Test & Build, Format
Check, and Browser contracts and visual regression all passed.

Safe production probes preserved canonical hashes for all-play-all (seven rows),
invalid advanced type, full standings and the manager statistics sample. Login
and session endpoints returned 200. Manager Profile/contributors/tournaments,
Tournament list/detail/fixtures and reference feature pages retained login
redirects. Anonymous manager squad/round requests retained private/no-store 400
responses. Deployment-scoped error/fatal and 5xx queries returned no entries;
sampled responses and logs contained no sensitive-value patterns. No production
mutations or authenticated production visual review were performed.

The code batch is complete, but the overall migration is not. Next: Manager Profile
page/service orchestration and desktop/mobile component ownership, with existing
presentation preserved. The [overview](migration-overview.md) distinguishes the
remaining regular domain work, temporary adapters and separate security gates.
This documentation-only receipt will accompany the next batch rather than trigger
an additional deployment solely to record the deployment ID.

## Manager Profile completion — in progress

Branch `refactor/manager-profile-completion` starts from fetched clean main
`084bd9fe` plus its local documentation receipt `1a2c0c68`. The main checkout and
unrelated worktrees are preserved. Baseline typecheck, 66 focused Managers and
Tournaments tests, and graph checks (738 modules, 15 entrypoints) passed.

Scope: `/user/[id]` desktop/phone overview and `/user/[id]/[section]` for season,
squad, evolution, contributors and competitions. Profile orchestration now uses
the existing Managers services and deliberate Tournaments server contract. Pages
retain framework parsing/presentation/section guards only. Profile-specific cards
and screens move into Managers; shell-owned UserSelector stays global. Existing
loading and parent error/auth boundaries remain unchanged.

Compatibility: original ID strings remain uncoerced; mobile route matching and
desktop hash redirects happen before reads. Main retains rendered missing-manager
states, not new 404s. Phone overview starts two reads, desktop five; sections read
statistics first and reuse them for season. Mobile rows explicitly preserve the
legacy first-array/first-20 behavior (season transfers, squad risers), label/value
precedence, links and Spanish formatting, including non-finite display text.
No extra cache, internal REST request, database query or dependency is introduced.
The existing League Dominance browser request retains independent loading/error
behavior and the Standings API contract.

Desktop Tournament participation has an explicit field allowlist. Malformed legacy
phase functions/prototypes already rejected by RSC now fail before reaching presentation with
a generic internal error; they are not coerced into a valid phase. Phone section
projection still ignores those unused fields. Null-name and other existing invalid
data behavior is not silently corrected during this structural move.

Legacy user and Tournament adapters remain for Dashboard, Assistant, Lineup and
other unmigrated callers; no duplicate queries are retained. Both Profile pages
are registered in architecture policy without adding exceptions. Full validation,
baseline browser comparison and release verification are pending; do not mark the
Profile milestone complete yet.

Independent source review found no compatibility blocker. The ten moved desktop
JavaScript components have identical emitted runtime to their originals; typed
JSDoc props and import paths establish ownership without visual changes. Focused
combined tests passed (204); the full suite passed 1,043 tests with one existing
skip. Lint retains 25 existing image warnings. Production audit reports zero
findings; full audit reports five moderate development-tool findings in the
unchanged lockfile (Drizzle/esbuild chain and humanfs). No dependencies changed.

The unchanged original Profile at `1a2c0c68` passed desktop/iPhone semantic tests
and 14 baseline screenshot comparisons using the same enriched synthetic fixture.
Tests preserve real section-link navigation rather than suppressing WebKit console
errors from aborted requests. Candidate browser comparison remains pending.
Profile screenshots are explicitly macOS-only until original Linux baselines can
be captured; Linux still runs all semantic checks and existing reference-feature
visual checks. Docker was unavailable locally and no machine configuration changed.

Combined `npm run verify` completed successfully on Node 24.20.0: skills, graph
(743 modules, 17 protected entrypoints), docs (55 notes), typecheck, 1,043 tests
plus one existing skip, lint, database-disabled production build, schema metadata
(38 tables, no drift), Drizzle check and diff check. Build warnings only reported
the baseline absent provider configuration. No application environment files were
loaded and no production database was used. Full disposable browser verification
is the remaining local release gate.

Final source verification was repeated after guarding the inherited `__proto__`
phase case: `npm run verify` passed with 1,044 tests and the same existing skip,
lint/build warnings and schema results. The first complete candidate browser run
passed 62/63 cases and all 14 original Profile screenshots; the tablet error guard
caught hard-navigation cancellation. The unchanged original reproduced that failure
three times (all completed responses 200, cancelled requests unresolved, no observed
5xx). New tests now wait for network settling before desktop document navigation
and log directly into the missing-profile target. No browser error guard is weakened.
Two earlier local server stream-close messages correlated with existing shell-test
teardown; source inspection identifies RSC cancellation, but those exact messages
were not reproduced in three baseline shell runs. Baseline traces did show cancelled
teardown requests and no 5xx. Keep these bounded observations distinct from production
error checks. The final complete browser rerun remains pending.

Final `npm run test:e2e:local` passed all 63 cases across nine viewports, including
18 Profile cases and all 14 unchanged original Profile screenshots; existing
Matches/Teams visual comparisons also passed. No browser/API error guard failed.
One stream-close warning remained at existing iPhone15 shell-test teardown; no
application workaround or log suppression was introduced. The baseline checkout
was restored clean. The Profile implementation is locally complete and validated;
integration, CI and production verification are the remaining release gates.

## Manager Profile production release

Implementation `612426cb` and browser/evidence commit `aba0271e` were integrated
by clean fast-forward, carrying prior receipt `1a2c0c68`. Ordinary main push
succeeded. Main and origin/main are `aba0271e374706ccf0353f1292fdfb8db8c69c64`.
Vercel `dpl_6QGyfyBtvWXUQbgU3d65psLMNWC9` is READY at that exact SHA and the
production alias (`advanced-euroleague-biwenger-stats-4m7tmd888.vercel.app`).

Safe production verification passed: login/session 200; Profile and all five
sections retain login redirects; Matches, Players and Team redirects remain.
Explicit populated-manager statistics, rounds and squad reads return 200 with
exact private/no-store headers; anonymous squad/rounds retain private 400s.
Head-to-head still returns seven rows and matches its pre-release response hash.
Deployment-scoped error/fatal and 5xx queries returned no entries; sampled responses
and logs contained no sensitive-value patterns. These are bounded observations,
not proof of all future requests. No authenticated production visual review or
production mutation was performed.

CI `34103352432` build/tests and formatting passed, but the browser job failed:
62/63 cases passed; the tablet-768 Profile case and its retry reported cancelled
shell RSC prefetches in the unchanged browser-error guard during desktop document
navigation. The same failure class reproduced on the original application locally;
the network-idle wait passed the full local suite but did not resolve CI reliably.
No production regression has been demonstrated, and no rollback was performed.
Release verification remains blocked until this test failure is resolved without
weakening the error guard. No further feature or release work was started.
Manager directory and unrelated analytics
remain separate scopes, as listed in the [overview](migration-overview.md).
This receipt is a local documentation follow-up to accompany the next batch, avoiding
an extra deployment solely to record the deployment ID.

## Manager Profile browser verification correction

The follow-up `fix/manager-profile-browser-tests` is isolated in
`../biwengerstats-next-manager-profile-browser-fix`, based on production `aba0271e`
and fast-forwarded through the local release receipt `175c25b9`.
No application, authentication, schema, dependency, fixture guard or CI configuration
changes are included. This closes verification for Profile; it starts no new feature.

The unchanged test reproduced cancellation errors in two of three tablet Profile
runs (`npm run test:e2e:local -- manager-profile.spec.ts --project=tablet-768
--repeat-each=3`); all three missing-Profile cases passed. Repeated document replacement
was separated from presentation checks. The same authenticated context now requests
all five section routes without following redirects, checking exact 307 destinations
or Next's structured streamed redirect error. The original application confirmed that
its 200 HTML response carries a Flight redirect record without a refresh meta tag.
An initial meta-only assertion was therefore rejected, not imposed as a new contract.

The fixture-specific decoder parses JSON without executing scripts, requires exact
redirect destinations, rejects unrelated errors and unsupported representations, and
checks any redirect meta for contradictions. Negative browser tests cover misleading
HTML, wrong destinations/types/statuses, unrelated errors, malformed wrappers,
unsupported payloads and conflicting meta; split-chunk reconstruction is checked too.
Desktop rendering and phone navigation remain unchanged. No prefetch was blocked or
browser error filtered. The repeated original-code comparison also exposed an
incomplete overview screenshot: it contained chart axes but no bars, whereas the
unchanged original finished drawing its bars and failed that comparison three times.
The test now brings the chart into view and waits for painted bars and both score
labels before capture. The old section snapshots also encoded accidental hover and
sticky-header positions from document replacement. Even with DOM-ready painted bars,
the full-document overview could omit offscreen SVG pixels; the exact browser cause
is not established. The desktop overview now captures the header/identity viewport,
while all five dedicated section images retain full content coverage and the chart's
painted bars. Desktop captures now reset the
pointer and scroll instantly to the origin, then use document-coordinate clips
for non-chart sections without locator auto-scrolling. The SVG chart is captured
while visible in the viewport, after checking painted geometry and score labels;
offscreen chart clips proved unreliable too. Chart tooltip interaction is explicitly tested
separately. Affected references must be regenerated and reviewed from the unchanged
original implementation in that same resting state, never from migrated output or
to hide a chart regression.

Final focused candidate verification passed all nine repeated tablet cases. Original
implementation comparisons, the complete browser suite and full verification are
recorded below when complete. Authenticated read-only production desktop review was
possible using an existing session: all five sections rendered, contributor expansion
and collapse worked, and no console errors were recorded. No credentials were handled
or production mutations submitted. Native-phone production review remains manual.

`npm run verify` passed twice: six packaged skills, architecture graph (743 modules,
17 protected entrypoints), 55 documentation notes, typecheck, 1,044 unit/contract
tests plus one existing skip, lint (zero errors; 25 existing image warnings), the
database-disabled production build, schema metadata (38 tables; no drift), Drizzle
check and `git diff --check`. Final capture-only refinements also passed typecheck
and are exercised by the subsequent complete browser run. Missing-provider build
warnings are unchanged. Earlier browser shell cases also emitted the previously
observed stream-close warning; no filter or application workaround was added.

Original-implementation verification at `1a2c0c68` passed nine repeated tablet
and nine repeated iPhone cases. Final desktop verification passed six cases across
two repetitions without snapshot updates. Four desktop references (overview,
season, evolution and competitions) were captured exclusively from that unchanged
original application and visually reviewed; the other ten Profile references are
unchanged. The original comparison worktree was restored clean and retained.
Independent final diff review found no actionable issues or scope expansion.

Final `npm run test:e2e:local` passed all 72 cases across nine device/viewport
projects, including all Profile reference comparisons, using a disposable synthetic
database and the final production build. The runner shut down its database normally.
The browser-error guard, application sources, dependencies, schema and CI workflow
remain unchanged. Remote CI and production verification follow the ordinary main push.

### Browser correction release receipt

The correction `713d2a3b571466337a427d50396d05614ba6d45e` and prior documentation
receipt `175c25b9` were integrated by clean fast-forward and pushed normally to main.
Vercel deployment `dpl_9ASk8SVahwohAoQFdjDU9KCQPGHM` is READY at that exact SHA,
serving the production alias and
`advanced-euroleague-biwenger-stats-p0x6vcgwi.vercel.app`.

Post-deployment read-only checks passed: login/session 200; Profile and all five
sections, Matches, Players and Team retain login redirects. Explicit manager
statistics, rounds and squad APIs return successful 200 envelopes; anonymous rounds
and squad retain 400 error envelopes. All five API cases preserve the exact
`private, no-store, max-age=0, must-revalidate` header. An initial smoke assertion
omitted the existing final directive; inspection corrected the assertion, and the
rerun passed without changing the application. Sampled responses and logs showed no
sensitive-value patterns; deployment-scoped error/fatal and 5xx queries returned no
entries. These are bounded observations, not guarantees about future requests.

The existing authenticated desktop session was reviewed earlier in this task against
the identical application source: section content, contributor expansion/collapse
and console checks passed. Native-phone production visual review and Linux Profile
visual baselines remain explicit manual/future checks; automated Linux semantic
coverage is retained. No application, authentication, schema, dependency, credential,
fallback, environment or CI configuration changes were made. No new feature started.

GitHub CI `34110324902` completed successfully at `713d2a3b`: Test & Build,
Browser contracts and visual regression, and Format Check all passed. The previous
Profile CI blocker is closed. Existing local image/provider/stream-close warnings
and GitHub's Node 20 action deprecation notice were not suppressed or mixed into
this scoped fix. This documentation-only receipt remains local on the task branch
to accompany the next batch, avoiding another deployment solely to record its ID.

## Rounds read completion — locally verified, not integrated

`refactor/rounds-read-completion` starts from fetched clean `713d2a3b` and carries
the unpublished Profile receipt `9d06ee0c`. The sibling worktree is
`../biwengerstats-next-rounds-read-completion`. Baseline `npm run verify` passed:
1,044 tests plus one existing skip, typecheck, graph (743 modules/17 entrypoints),
lint (25 existing image warnings), production build, documentation, schema metadata
(38 tables), Drizzle and diff checks. No application environment files were loaded.

This batch targets the complete `/rounds` historical read experience and the four
phone sections (`lineup`, `stats`, `history`, `comparison`), plus all eight existing
`/api/rounds/*` handlers. Results, historical lineup analysis and formation statistics
are distinct from the private Lineup feature/provider operations, which stay untouched.
The calendar foundation remains unchanged. Unrelated last-round Home/Dashboard
projections and Predictions calendar helpers remain explicit legacy consumers.

Parallel tasks separate query/calculation extraction from services/API contracts;
the coordinator owns screen composition, graph registration and browser evidence.
The same SQL, season snapshots, 200ms desktop background loading, public explicit-ID
fantasy read policy, HTTP headers, permissive input quirks and scoring rules are kept.
The server models allowlist selected fields while preserving existing field names,
numeric strings, nulls and partial-result behavior. No new cache is introduced.

The shared active-manager directory SQL now has one narrow database infrastructure
module and a Rounds query adapter. Importing the Managers barrel would introduce
Rounds -> Managers -> Players -> Teams -> Matches -> Rounds; duplicating its query
would also be wrong. Existing users.getAllUsers remains an adapter to the same SQL.
This does not migrate manager-directory screens or unrelated analytics.

Rounds owns its desktop components, phone screens and pure performance calculator.
The historical HeadToHeadCard in the old Rounds folder is consumed only by Compare
and remains there pending the Compare slice. The obsolete global performance hook
has no remaining consumers and is removed. Pages stay thin and reuse feature services;
desktop browser requests remain deliberate interactive reads, not Server Component REST.
The two pages and eight handlers are registered with the graph checker; twelve exact
existing page-auth infrastructure edges document the separate Accounts security gate.
There are no new route-query exceptions or checker relaxations.

Original desktop/phone browser references are captured against unchanged `9d06ee0c`
application code in the retained browser-fix worktree. Initial test draft assumptions
about fixture names and heading semantics were corrected from its rendered output;
no application fix or browser guard suppression was needed. The final original
desktop/iPhone run passed four comparisons (two repeats per viewport) without
snapshot updates. All nine copied PNGs are byte-identical to those originals; the
temporary baseline worktree is clean and its references retained in ignored test artifacts.

Independent review compared 70 original/migrated service scenarios: serialized JSON,
rejection type/message and ordered dependency calls matched. All 23 extracted SQL
expressions match apart from whitespace, and the 23 moved desktop components have
unchanged non-import emitted JavaScript. Typed allowlisting mappers preserve nulls,
optional fields, nested ideal-lineup envelopes and numeric strings. Repeated page
query inputs remain passed through at runtime; no new ID coercion was introduced.

Post-change `npm run verify` passed: 1,151 tests and one existing skip, typecheck,
architecture graph (764 modules/27 entrypoints), documentation, lint (the same 25
image warnings), production build, schema metadata (38 tables, no database connection),
Drizzle and diff checks. The added repeated-query regression also passes in the
139-test focused Rounds/API/calculator/directory suite. React review retained existing
loading order and interactions, with server-owned serializable screen models and no
new client data layer.

Final validation after the additional regression: full suite 1,152 passed plus one
existing skip (169 passing files); focused suite 139 passed; typecheck and documentation
reruns passed. The full disposable PostgreSQL/production-build browser run passed all
81 cases across nine viewports, including the nine unchanged original Rounds images.
The existing missing-provider notices and occasional destination-stream-close messages
remain visible; browser/API error guards were not relaxed. A scoped formatting check
found one new test file needing formatting; it was formatted and its rerun passed.

This branch is local only: no merge, push, deployment, production database operation,
schema, dependency, credential, fallback or environment change. The primary and original
baseline checkouts are clean. The unpublished Profile receipt accompanies this batch.
Linux Rounds screenshot references and authenticated real-data production visual review
remain outstanding; Linux semantic coverage is enabled. Recommended next bounded read
batch: Standings performance and initial-squad/draft analytics with formula tests,
followed by its remaining screens. No other migration slice was started.

## Task 22 infrastructure closure

The [Task 22 receipt](../migration/reports/task-22-infrastructure-cache.md) records the current
infrastructure audit based on main `89267368`, including the new price-history sync and cash
reporting command. Ownership remains in shared infrastructure; advisory-lock cleanup and
cache lifecycle contracts are verified separately from UI migration. Refer to the master
tracker for integration status and the receipt for actual validation results and retained limits.

## Task 25A non-UI ownership closure

Implementation `55893d73` on `refactor/ownership-closure` is verified locally, not merged or pushed.
The [25A receipt](../migration/reports/task-25a-ownership-closure.md) records 42 retired runtime
adapters/helpers, direct Assistant/Team/Lineup contracts, retained shared projections, a reproducible
1,109-module inventory and 119 protected entrypoints. Full verification passed with 2,836 tests
and eight existing skips; the disposable phone Lineup browser regression and PostgreSQL
integrity checks passed. Task 25 remains open: 25B follows Tasks 23–24, and 216 exact
authentication/credential persistence exceptions remain separately gated.

## Task 25B UI ownership reconciliation

The [25B receipt](../migration/reports/task-25b-ui-ownership.md) records the combined
25A and shell candidate on `refactor/ui-ownership-closure`. The final shell service and
unused component/layout barrels are retired; season composition has a typed, server-only
request contract. Architecture coverage now includes 124 protected entrypoints. Full local
tests, production build and browser acceptance were deferred by explicit user request;
CI verification remains pending. Section/theme/capability adoption and the 216 exact
authentication/credential exceptions still prevent full Task 25 closure.

## Task 25 deferred authentication ownership

The [authentication ownership receipt](../migration/reports/task-25-auth-ownership.md)
records the follow-up to merged PR #50. Login and JWT refresh queries move into an
authentication repository; application credential consumers use a server-only contract.
Exact internal dependency enforcement replaces 216 per-entrypoint exceptions and includes
the NextAuth handler among 125 protected entrypoints. The change is implemented on
`refactor/auth-ownership`; integration and broad acceptance are not implied. UI-owned
compatibility remains with the parallel UI migration and keeps full Task 25 closure open.

## Task 26 regression acceptance

[Draft PR #53](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/53) corrects stale
Task 25 boundary tests and adds populated-Market CI coverage plus full browser sharding.
Code candidate `9ae1b9fd` passes standard CI (2,872 tests, eight skips) and Linux browsers
(261 default passes, 27 skips; nine populated-Market passes). macOS reports 12 default
screenshot failures and one populated-Market phone screenshot failure; the two Rounds/
Standings phone differences reproduce. Original screenshots and strict comparisons remain
unchanged. The [acceptance receipt](../migration/reports/task-26-regression-acceptance.md)
records evidence and decisions still required; Task 26 is not complete and Task 27 is
not authorized by this validation result.

## Task 26 closure follow-up

PR #53 merged at `0736b96d`; main CI, Vercel production and the post-deploy smoke check
all passed. PR #52 authentication ownership is integrated, superseding the earlier
branch-only status above. Global runtime service adapters and per-entrypoint auth
exceptions have been retired; live presentation compatibility remains supported during
UI adoption.

[PR #54](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/54) fixes the phone
background and bids findings and reconciles reviewed desktop shell references. The
[Task 26 receipt](../migration/reports/task-26-regression-acceptance.md) is the current
verification record, including original Linux visual-reference coverage limits.

Task 26 final macOS comparisons passed on `16020bba`: 60 default cases with four expected
project/fixture skips, plus both populated-Market desktop/iPhone cases. No phone reference
was updated. Sixteen desktop references reflect the reviewed merged shell; thresholds and
masks are unchanged. Task 26 is complete for the documented architecture scope. Task 27
reconciles the final PR #54 merge with main CI and the production deployment.

## Post-closure ownership audit follow-up

The audit of main `016d2488` found business rules inside legacy Lineup/Schedule presentation
and direct Hoopgrid CLI persistence that import-only checks did not identify. The
[ownership residue receipt](../migration/reports/ownership-residue.md) records the bounded
follow-up on `refactor/ownership-residue`. Presentation migration and production acceptance
remain separate. Earlier milestone reports above are historical evidence, not an exhaustive
assertion that legacy components contain no domain rules.

Review of ownership candidate `3cadaeb5` additionally identified the nullable Schedule date
contract and duplicated offer financial projections. The same branch closes these through
Lineup's public contract; see the receipt's review follow-up for preserved behavior and checks.

## Task 27 — Architecture release reconciliation (2026-09-28)

The [Task 27 receipt](../migration/reports/task-27-release-reconciliation.md) supersedes
branch-only and pending-release statements above. Domain ownership PR #55 (`016d2488`)
and residue PR #58 (`d6d268ca`) are integrated ancestors of remote main. Exact-merge CI,
all browser jobs, production deployment and deployment smoke passed for `d6d268ca`.

Current remote main and production alias were verified at `fbda5b28`, a descendant with
only roster portrait data and UI documentation changes. Production is READY; read-only
smoke passed 4/4 and the selected one-hour runtime-error window returned no errors.
The latest descendant CI was still running at inspection, distinct from the successful
architecture-merge CI. Architecture checking passes with 1,072 modules, 125 protected
entrypoints and no policy exceptions.

Task 27 release verification is complete for architecture. This documentation reconciliation
still requires integration. Retained database/season/provider/auth infrastructure and shared
competition contracts have explicit owners; live UI compatibility remains under the separate
UI migration. Sync functionality and UI adoption are not expanded by this acceptance.
