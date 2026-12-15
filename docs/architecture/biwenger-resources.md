---
title: Biwenger resource inventory
description: Initial L2 evidence for sharing resource contracts across scheduled and private consumers.
audience:
  - maintainer
  - contributor
  - agent
status: active
---

# Biwenger resource inventory

See the [endpoint inventory](biwenger-endpoints.md) for the expanded call graph, public sources and evidence gaps.

[Roadmap](../consolidation-roadmap.md#stage-5c-biwenger-resource-boundaries) · [Proposed ADR-0012](../decisions/0012-biwenger-resource-boundaries.md)

Initial repository survey at `216dcfb1` on 2026-12-15. These calls appear in application code. Provider support, completeness and unused endpoints require independent evidence. No live requests were made.

## Observed consumers

| Resource and calls                                                            | Evidence                                                                                                                                                                                                                    | Authority and limits                                                                                                                                                     |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Membership and squad · GET /account, GET /user with selected fields           | [Membership](../../src/features/provider/server/account-membership.ts), [seller resources](../../src/features/provider/server/seller-resources.ts), [scheduled squads](../../src/lib/sync/modules/biwenger-squads/index.ts) | Private identity and roster evidence is scoped to the seller. Scheduled comparison needs full coverage before replacing ownership.                                       |
| Offers · POST /offers, PUT /offers/{id}                                       | [Commands](../../src/features/market/commands/server/services/market-command.service.ts), [acceptance](../../src/features/market/commands/server/services/offer-acceptance.provider.ts)                                     | A purchase offer, acceptance and rejection require different proof. M3 can confirm a lost reply only with the matching accepted offer. Retention is unverified.          |
| Listings · GET /market                                                        | [Scheduled market](../../src/lib/sync/modules/biwenger-market/index.ts), [private market](../../src/features/market/live/server/services/live-bidding.service.ts), [endpoint mapping](../../src/lib/config.js)              | Scheduled data feeds a market-day snapshot. A private selection can recheck terms. It cannot establish full coverage.                                                    |
| Listing, team listing, immediate sale and withdrawal · POST or DELETE /market | [Market service](../../src/features/market/commands/server/services/market-command.service.ts)                                                                                                                              | Listing changes do not prove transfers. Immediate sale currently calls a local owner clear after dispatch. Review its evidence separately before extending seller logic. |
| Bid count · POST /market/bids                                                 | [Live bidding](../../src/features/market/live/server/services/live-bidding.service.ts)                                                                                                                                      | Potential credit cost. Preserve explicit access checks, own-listing exclusion and zero retries. Never use as automatic recovery or evidence of a particular bid.         |
| Lineup · PUT /user                                                            | [Lineup command](../../src/features/lineup/server/services/lineup-command.service.ts)                                                                                                                                       | Formation and captain validation belong to the action. Identify a round-specific read before confirming a saved lineup.                                                  |
| Player names · GET /competitions/euroleague/data?lang=es                      | [Live bidding](../../src/features/market/live/server/services/live-bidding.service.ts)                                                                                                                                      | Optional enrichment. Names do not establish player identity or ownership.                                                                                                |

## First reuse test

Trace the same listing through the [scheduled adapter](../../src/lib/sync/modules/biwenger-market/retrieve.ts) and private market. The scheduled market day starts at 05:00 in Madrid. The [snapshot reader](../../src/lib/sync/repositories/market-listings.ts) compares player, price and seller for one season and day.

- With two saved listings, a private read selecting one must leave the other untouched. Recheck seller and price before using earlier intent. A changed listing requires fresh intent.
- With a complete scheduled response, compare the whole day. Exercise duplicate players, conflicting sellers, day rollover and unchanged replay. Test an overlapping write before allowing publication.
- With malformed data or uncertain coverage, preserve existing rows. Compare sanitized fixtures from both consumers before sharing a parser. Keep separate adapters if the fields differ.

The [database schema](../../src/lib/db/schema.ts) separates market listings, lineups and historical transfer bids. Historical bids linked to a transfer cannot establish an outstanding private purchase offer. Do not infer a new table from a provider response.

## Remaining research and handoff

1. Trace the remaining scheduled modules, compatibility wrappers and direct calls, including board events, rounds, balances and player data. Record method, field selection, identity, pagination, cost, cache policy, retry behavior, consumer and local destination.
2. Check published provider documentation and authorized, redacted observations for missing capabilities. Record source and date. Keep undocumented candidates unverified until demonstrated. Do not probe production, spend credits or execute actions during discovery.
3. Establish whether accepted or rejected offers remain visible, whether an individual bid can be correlated and whether the saved lineup can be read for the intended round. Without proof, preserve uncertainty and avoid a local write.
4. Review the first pair of consumers and the seller exception against ADR-0012. Then scope independent proposals for shared market reads, snapshot comparison and individual commands where evidence permits. Each proposal must name the existing behavior it preserves and how to disable its consumer independently.
