# Design

## Context

R7, R9, R12 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Depends on M4 and M5. The scheduled reader uses fetchMarketListings. The similarly named fetchMarket reads the board. The private service also fetches account capabilities.

## Goals / Non-Goals

Share proven listing fields behind the existing provider boundary. Keep coverage and private capabilities explicit per consumer. Exclude action migration, public API changes, credit consumption and new persistence.

## Decisions

1. Compare synthetic scheduled and private market fixtures before choosing shared fields. Put only common identity, seller and amount parsing behind the existing provider server entry point. Keep scope-specific projections in their own adapters.
2. Preserve explicit credentials, private no-store, listing eligibility and the free-count gate. Sync must never call the bid count or a mutation. Keep the 05:00 Madrid day rule and duplicate handling in the scheduled path. Never promote a private selection to a full snapshot.

## Risks / Trade-offs

Provider payload variants can differ. To mitigate this, share only the proven intersection and keep separate field adapters where needed.

## Migration Plan

Switch scheduled and private callers separately with request-count and projection parity. Roll back one adapter without repeating any action. No schema changes, production operations or real provider commands are required.
