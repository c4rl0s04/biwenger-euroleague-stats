# Design

## Context

F1 · R2, R11 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Build on M4. The current active member list determines which rosters count as complete. Market replacement deletes omitted rows for one season and day.

## Goals / Non-Goals

Classify coverage for the requested league, season and market day before interpreting absence. Exclude new database markers, guessing coverage from counts and changes to private seller recovery.

## Decisions

### Scope and evidence

The provider adapter validates the M4 envelope and returns typed observations for the resolved season, league and requesting actor. Reject contradictory scope, restricted views, explicitly partial results and unfinished pagination. Keep the requested manager and trading day where applicable. The reconciliation policy compares those observations with the saved baseline and authorizes only the effects below. Sync orders the reads and publication. Writers recheck the original baseline in the transaction, including on ownership replay. Never hold a transaction open across network calls.

Operational acceptance permits a specific write under the checks below. It does not certify every absence. Stronger evidence means a documented complete source or verified terminal traversal for the exact population and scope. Independent confirmation must explicitly establish the particular departure or empty roster for that identity and season. Another omission, a repeated response, a body flag or a count alone cannot provide it. No independent confirmation source is established by this investigation. Until one is supported, leave those exceptional writes blocked.

### R04 · Active membership

Read `GET /league/{league}?include=all&fields=id,users(id),standings`. Require the echoed league, configured actor in both lists and identical nonempty sets of valid unique manager IDs. Compare sets without relying on order. Accept initial load, unchanged membership, additions and returns when all previously active IDs remain present. Capture sizes separately for R03. Missing size prevents roster certification without invalidating otherwise proven membership.

For each missing active member require independent departure evidence or stronger coverage for the whole active list. One unexplained omission blocks the entire membership proposal, including additions, and withholds dependent certification. After a confirmed departure, use the newly committed active set for a fresh roster comparison. Never clear ownership from the membership decision alone.

### R03 · Ownership

Capture the local ownership baseline before roster retrieval. Use the accepted R04 observation from this run or obtain it afresh for isolated repair. The observed set must equal the active baseline exactly. For each manager require a nonnegative integer `teamSize`, fetch `GET /user/{manager}?fields=id,players`, verify the echoed identity and compare the distinct valid player IDs with that manager's expected size. Reject simultaneous claims by different managers. A nonempty verified roster may change assignments. An empty list requires size zero. If it would erase prior assignments, require additional independent confirmation of the empty team or stronger roster coverage.

After all roster reads, repeat R04 for the same actor and season. Compare the league, exact manager sets and size by manager with the first observation. Any missing evidence or drift withholds the entire ownership publication and fresh opening certification. A concurrent local change yields conflict even on replay. A stable replay may certify ownership without writes. Existing board and price prerequisites still apply to opening rosters.

### R06 · Daily sales

Use scheduled `GET /market` with the scoped league and actor headers. Compare normalized player keys for the resolved season and Madrid trading day. Preserve the existing equivalent-duplicate and conflict rules. Allow inserts and compatible updates when every saved key remains present, including the first load of a day. This does not certify the full market. A known contradiction in seller identity or visibility blocks publication.

If any key disappears, require stronger coverage for all sellers, free players and the exact cycle before replacing that day. Otherwise retain the whole day, including prior prices, and report blocked. A private actor's listings can corroborate that actor alone. A first empty observation over an empty baseline is a no-op. Clearing a nonempty day requires verified complete empty sales. Preserve other days. Keep 05:00 Europe/Madrid as the local storage boundary. Block a read spanning that boundary or an ambiguous cycle. Local time or individual expiry times cannot prove a provider rollover.

## Risks / Trade-offs

Both membership collections may share a filter. Equal-size player substitutions can pass the checks and the reads are not atomic. These are accepted residual risks for ordinary publication. A real departure, final player sale or removed listing can remain stale while stronger evidence is unavailable. Report the affected resource and missing evidence without exposing private data.

## Migration Plan

Enable each resource independently after its positive and negative controls pass. On rollback retain rows and withhold unverifiable replacements. No schema changes, production operations or real provider commands are required.

## Coverage investigation · 2026-12-15

### Evidence and limits

The review covers the [endpoint inventory](../../../../docs/architecture/biwenger-endpoints.md), the scheduled and private clients, the public sources below and synthetic CLI tests. The initial desk review used no authenticated traffic. The subsequent read-only observations are recorded separately below. No public completeness contract was located for these exact EuroLeague requests. This leaves coverage unknown for each resource. It does not show that Biwenger actually truncates results.

- **R04 · GET /league/{league}?fields=standings.** The [preflight](../../../../src/lib/sync/preflight.ts) checks that the configured user appears. [Standings preparation](../../../../src/lib/sync/standings.ts) accepts a nonempty list with unique IDs. Neither establishes that every active manager appears. Biwenger describes [group rankings](https://www.biwenger.com/faq/pestana-participantes/) and [the consequences of leaving and returning](https://www.biwenger.com/faq/que-ocurre-con-los-jugadores-de-un-usuario-que-es-expulsado-de-la-liga/). These rules do not define how inactive, expelled or returning managers appear in this private league response. Compare the active ID set with an independent authoritative participant list and check departures and returns. A [community football client](https://github.com/pabmetrics/agente-biwenger/blob/main/docs/api-biwenger.md) uses a different field selection. Treat that as a research lead only.
- **R03 · GET /user/{manager}?fields=players.** [Retrieval](../../../../src/lib/sync/modules/biwenger-squads/retrieve.ts) labels the response with the requested ID. The [scheduled parser](../../../../src/features/provider/server/seller-resources.ts) checks the envelope and player identifiers but accepts an empty array and does not compare an echoed manager ID. [Ownership comparison](../../../../src/features/ownership/server/policy.ts) can clear omitted players. Check self and opponent visibility, manager identity, league and season, hidden or restricted teams, pagination and a legitimately empty team. Require evidence for each roster independently of R04. A private self read can corroborate that actor alone.
- **R06 · GET /market.** The [client](../../../../src/features/provider/server/client.ts) sends league and user headers. The URL alone cannot establish scope. The [private reader](../../../../src/features/market/live/server/services/live-bidding.service.ts) uses actor-specific context. Compare own, other-manager and free listings, including seller changes, duplicate players, filters and empty responses. The [local 05:00 Madrid rule](../../../../src/lib/sync/modules/biwenger-market/retrieve.ts) labels a stored day. The [general market FAQ](https://www.biwenger.com/faq/cuando-se-anaden-nuevos-jugadores-al-mercado-de-fichajes/) describes a local 05:00–07:00 window and configurable frequency. It supplies no exact EuroLeague rollover guarantee. Check league settings and cycle identity independently of local dates. Preserve the existing day boundary pending a separate decision.

### Authenticated observations · 2026-12-15 around 22:30 UTC

One configured EuroLeague league, one requesting account and one short observation window. Direct GET requests used the scheduled league and user headers and the configured fallback version. The probe bypassed the sync writers. It compared identities in memory and retained only aggregate results and field names. The three default responses returned HTTP 200 with no observed pagination links, range headers, cursors or collection totals. This does not exclude silent limits.

- **R04.** The default standings projection returned six distinct managers including the requesting actor, without an echoed league ID. `GET /league/{league}?include=all&fields=id,users(id),standings` echoed the requested league and returned six distinct user IDs matching the standings set exactly. All six standings rows exposed integer `teamSize` values. Asking for `standings(id,teamSize)` without `include=all` yielded zero sizes. With it, nested field selection still returned additional fields. Discard these during mapping. The two sets share a response and may share filters. Their agreement cannot prove absence or establish what happens after an exit.
- **R03.** All six default projections returned only `players` under `data`. With `fields=id,players`, all six echoed the correct manager ID. Every unique roster count matched its corresponding standings size. Both totals were 88, with zero duplicate or cross-owned players. Manager IDs and sizes remained stable across the roster reads. No roster was empty. These checks detect some omissions and scope errors. They cannot detect an equal-size substitution or prove an atomic snapshot across requests.
- **R06.** The observed market contained 64 distinct players. All 44 manager listings from three sellers matched retrieved ownership. None of the 20 free listings appeared in any roster. For the requesting actor only, `GET /user/{manager}?fields=id,players,market` exposed 14 listings. Matching `market[].playerID` to `sales[].player` gave 14 matches including price and expiry. Four distinct expiry values occurred across the market. Neither a single expiry nor the local clock identifies the whole cycle. No independent full inventory of free or other managers' listings was available.

### Verification protocol

1. Replay the ordinary CLI with synthetic HTTP responses and disposable PostgreSQL. The [current positive control](../../../../src/lib/sync/modules/biwenger-users/snapshot-coverage.integration.test.ts) injects verified scope. It demonstrates writer behavior only. At the time of the investigation the [scheduled reader](../../../../src/features/provider/server/snapshot-coverage.ts) returned the payload alone. Explicit negative signals can veto a replacement. Absence of such signals proves nothing.
2. Seek provider documentation or confirmation for each exact resource, competition, visibility and scope. Where authorized, compare read-only observations with independently known states. Record only field names, aggregate counts, equality checks and timing relative to the market cycle. Keep credentials, raw payloads and personal identifiers out of logs and fixtures. Use existing state transitions. Never trigger a sale, departure or roster change for research.
3. For paginated sources, establish ordering, stable scope across pages, unique identities and a documented terminal condition. Reject missing pages, repeated cursors, contradictory totals or a changing cycle. A repeated list, a matching count or a successful HTTP response alone cannot certify completeness.
4. If evidence remains insufficient, keep the affected replacement blocked. A separately confirmed individual fact can justify only that fact under an approved policy. Do not enable a whole snapshot from it. Keep #315 in draft until ordinary publication works with the real classification path and negative controls retain prior data.
