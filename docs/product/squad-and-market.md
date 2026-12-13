---
title: Squad and Market
description: Lineup management, market analytics, listings, offers, and transfer actions.
audience:
  - user
  - contributor
  - maintainer
  - operator
  - agent
status: active
---

# Squad and market

## Routes and behavior

`/lineup` displays the authenticated user's court, bench, roles, offers, and squad analysis. It can
initiate player swaps and market actions through dedicated APIs.

`/market` combines current listings and transfers with financial analytics such as value trends,
profit/loss, holding time, bidding duels, overpayment, liquidity, manager behavior, and player
availability. Market action endpoints support listing, removing, bulk listing, and accepting or
rejecting offers.

For one incoming offer, the server verifies the acting manager, roster, recipient and writable season
before sending acceptance once. The result separates seller departure (`ownership`), a guarded local
update (`persistence`) and board history (`history`). A pending read keeps the last confirmed state.
The scheduled sync reconciles outstanding projections. Check Biwenger before repeating an uncertain action.

## Implementation map

- Pages: [`lineup`](<../../src/app/(app)/lineup>) and [`market`](<../../src/app/(app)/market>).
- UI: [`src/features/lineup/components`](../../src/features/lineup/components) and
  [`src/features/market`](../../src/features/market) sub-domains (`catalogue`, `analytics`, `trends`, `screens`).
- Services: [Lineup reads and commands](../../src/features/lineup/server.ts) and
  [Market reads and commands](../../src/features/market/server.ts).
- Data: market queries under [`src/features/market`](../../src/features/market) (`catalogue/server/queries`, `analytics/server/queries`, `trends/server/queries`),
  current ownership, lineups, transfers, bids, listings, and market-value
  history under [`src/lib/db`](../../src/lib/db).
- HTTP: `/api/market/*`, `/api/users/lineup`, and player squad endpoints.
- Tests: market route/action suites plus sync-market and lineup-related tests.

## Safety and consistency

Market actions call the Biwenger API and can change external league state; they must use the
authenticated user's provider token and validate ownership and inputs. Read-side market analytics
depend on the synchronization history and can lag provider state between jobs.

`market_values` is durable price history. `player_seasons.price` is the current-season price cache
used by many queries and can be audited or repaired from history through the
[database safety runbook](../operations/database-safety.md). Ownership updates must handle sales,
eliminations, purchases, and current-squad snapshots without erasing historical facts.
