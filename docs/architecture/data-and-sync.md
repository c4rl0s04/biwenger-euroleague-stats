---
title: Data and Sync Architecture
description: Local-first ingestion, persistence ownership, sync orchestration, and write-safety invariants.
audience:
  - contributor
  - maintainer
  - operator
  - agent
status: active
---

# Data and sync architecture

The application is local-first with respect to analytics: provider data is ingested into PostgreSQL
before normal product pages query it. The assistant is the main runtime exception because it can
call OpenAI after building context from local data.

## Database access and ownership

[`src/lib/db/client.ts`](../../src/lib/db/client.ts) owns the shared `pg` pool and canonical Drizzle instance.
[`schema.ts`](../../src/lib/db/schema.ts) is the application schema source;
[`schema-validation.ts`](../../src/lib/db/schema-validation.ts) provides read-only schema readiness validation.
Committed Drizzle migrations are the only schema-mutation authority; routine application and sync
execution do not perform runtime DDL.

The current model separates durable identity from season-dependent state:

- Global identities: `users`, `players`, and `teams`.
- Season-scoped state: `user_seasons`, `player_seasons`, and `team_seasons`.
- Season facts: matches, manager rounds, lineups, ownership, transfers, prices, market listings,
  financial events, predictions, and player statistics.
- Official specialized data: mappings, team standings, play-by-play, and shots.
- Feature data: tournaments, assistant conversations, Hoopgrid, and synchronization metadata.

Global identity rows do not own attributes that vary by season. The exact table contract is in the
[data model reference](../reference/data-model.md), and the rationale is recorded in
[ADR-0005](../decisions/0005-season-scoped-domain-model.md).

## Synchronization flow

```mermaid
flowchart TD
  Command["Routine, bootstrap, live, or playoff command"] --> Preflight["Configuration and workflow preflight"]
  Preflight --> Lock["PostgreSQL advisory lock"]
  Lock --> Schema["Schema readiness"]
  Schema --> Season["Writable season guard"]
  Season --> Pipeline["Declarative pipeline selection"]
  Pipeline --> Steps["Ordered source-specific steps"]
  Steps --> Upserts["Idempotent mutations"]
  Upserts --> Cache["Clear in-memory cache on success"]
  Cache --> Unlock["Release lock and close connection"]
```

The command boundary is [`src/lib/sync/index.ts`](../../src/lib/sync/index.ts). The ordered contract
lives in [`pipeline.ts`](../../src/lib/sync/pipeline.ts): every step declares a descriptive ID, its
source, the tables or fields it owns, its supported modes, and its dependencies. There are no
numeric aliases or hidden retired steps.

[`SyncManager`](../../src/lib/sync/manager.ts) acquires the advisory lock, verifies schema readiness,
resolves a writable season and executes the selected steps in order. A failed step blocks its
selected dependants. Independent steps still run, and the run reports failure at the end.
Routine, bootstrap, and live execution share the same advisory-lock key, so they cannot overlap.

## Provider ownership and persistence

Provider boundaries are explicit:

- Biwenger owns fantasy identities, manager membership, rounds, fantasy points, lineups, board
  history, ownership, market listings, transfers, finances, and tournaments. Its explicit daily price
  history is reconciled independently of player biography enrichment; catalogue snapshots update
  the current season price cache, while the history step owns dated `market_values` records.
- EuroLeague Advanced API owns the official calendar, team/player mappings, team standings,
  sporting game data, season profiles, crests, play-by-play, and shots.
- A persisted match links the fantasy competition to an official EuroLeague game code, but sporting
  schedule, status, score, venue, and game metadata come from the EuroLeague integration.
- Player round rows can contain both Biwenger fantasy values and official sporting metrics, but
  those field groups have separate mutations and write ownership so one provider cannot overwrite
  the other provider's data.

The current official-data persistence model is:

```mermaid
flowchart LR
  EuroLeague["EuroLeague Advanced API"] --> Calendar["Schedule + game metadata"]
  Calendar --> Matches[(matches)]
  EuroLeague --> Boxscore["Player boxscore"]
  Boxscore --> PlayerStats[(player_round_stats)]
  EuroLeague --> Standings[(official_team_standings)]
  EuroLeague --> Schedule[(official_schedule_games)]
  EuroLeague --> PBP[(official_play_by_play)]
  EuroLeague --> Shots[(official_shots)]
  EuroLeague --> Mappings["official team/player mappings"]
```

Game-level official staging tables are no longer part of the current schema. Official schedule and
game state are consolidated into `matches`, while materialized player game/round metrics are stored
in `player_round_stats`. Granular play-by-play and shot data remain in their dedicated tables.

The EuroLeague integration is split into a validated HTTP client under
[`src/lib/api/euroleague`](../../src/lib/api/euroleague), orchestration services under
[`src/lib/sync/modules`](../../src/lib/sync/modules), and focused database
mutations under [`src/lib/db/mutations/official`](../../src/lib/db/mutations/official). The legacy
XML/API implementation is preserved in the `archive/euroleague-legacy-2025-26` Git tag rather than
remaining on the active execution path.

## Synchronization module boundaries

Each step under `src/lib/sync/modules` follows the same contract. The step's `index.ts` resolves
the scope and coordinates the work. `retrieve.ts` loads provider data or inputs for derived
steps. `prepare.ts` validates the source and computes normalized values in memory. Most steps load saved projections from `src/lib/sync/repositories` and passes them to the pure
`compare.ts`. `apply.ts` invokes the owning mutations in `src/lib/db/mutations`. The write
transaction checks the saved state the proposal relies on and reports a conflict when it has
changed. Provider calls finish before a write transaction opens.

[`pipeline.ts`](../../src/lib/sync/pipeline.ts) specifies ordered dependencies and how isolated
steps satisfy each prerequisite. An independent step may proceed after another step fails.
The phase log identifies the unit and the failed phase. The outcome log includes proposal and
commit counts, with the IDs of committed units where the step writes in batches. A full run can
complete with pending records or blocked steps. An explicit `--step` repair reports
`incomplete` on a block or conflict and exits with code `2`. Inspect its step outcomes to distinguish those
from a completed refresh with no changes.

Initial roster publication requires complete season board and ownership coverage and opening
prices for the calculated roster. A successful bootstrap saves the input digest in `sync_meta`.
An isolated run can reuse that evidence while the inputs are identical. Incomplete or stale
coverage preserves the saved roster.

The separate [website image importer](../../scripts/euroleague/sync.ts) uses the same phases
under `scripts/euroleague/import`. Its manifest is compared by season and official code, and
its transaction updates only images and their provenance. The schedule for the importer is
independent of the numeric sync steps.

## Invariants

- Mutating sync runs target one configured season and reject missing, unknown, non-active, or
  provider-mismatched seasons.
- Production future-season writes require confirmed season-aware reads.
- Season-varying player, team, and manager state must be written to its seasonal record rather than
  reintroduced on the global identity table.
- Concurrent sync workers must not write through the same advisory-lock scope.
- Sync mutations should be idempotent so a stopped pipeline can be safely rerun.
- Successful writes from a partial run remain safe to rerun. A single-step run can rely on
  prerequisites already stored in the database.
- Production schema mutation must never be hidden inside routine sync execution.
- Sporting totals and Biwenger fantasy points have separate mutations and cannot overwrite one another.
- Only squad sync replaces complete season ownership. Both squad sync and confirmed seller departure use [ownership](../../src/features/ownership/server.ts) for comparison and guarded publication. Immediate sale retains its separate market writer. Board ingestion never infers ownership.

Follow [database safety](../operations/database-safety.md), [season lifecycle](../operations/season-lifecycle.md),
and the [data sync runbook](../operations/data-sync.md) before executing commands.

## Infrastructure and cache lifecycle audit

The [Task 22 receipt](../migration/reports/task-22-infrastructure-cache.md) records retained
ownership, lock cleanup tests, cache keys and operational limits. Successful sync clears
only its process-local cache; GitHub sync jobs do not invalidate existing web-process,
HTTP or browser caches. The routine/bootstrap/live lock is not a blanket guarantee for
standalone maintenance/import commands. See the receipt before scheduling those commands
alongside normal ingestion.
