# Design

## Context

The #302 branch captures the original snapshot before network I/O. The CLI still owns comparison and the seller service uses separate repository methods.

## Goals / Non-Goals

Share ownership decisions without broadening write authority. Preserve the existing CLI, provider budgets, authentication, cache and HTTP contracts. Leave immediate sale isolated and document its separate writer.

## Decisions

1. Introduce a server-only ownership feature. Expose typed full-snapshot and confirmed-departure operations through its server entry point. Keep policy pure and database reads and writes in its repository. Accept the caller's database dependency so disposable CLI pools remain isolated. Never import sync modules from persistence.
2. Keep the original baseline and apply locks from #302. Compare sorted assignments for changes and all keys, nullable owners, versions, active members and eligible season binding for conflict. Pass only normalized evidence. Release read transactions before fetching. Never retry by refreshing just the baseline.
3. Market owns eligibility, single dispatch and revalidation. Require matching actor, player, league, writable season, original version, acknowledgment and complete postflight absence. A missing preflight offer cannot authorize database deletion. Preserve existing error envelopes and refresh affected private caches only after commit.
4. Return applied, unchanged, conflict or insufficient evidence with affected keys. Only successful complete imports grant coverage. Map failed seller writes to pending persistence and keep history independent. No command capability in publication.

## Risks / Trade-offs

Moving checks may introduce a second writer or bundle server code into clients. Verify import boundaries and remove obsolete paths only after tracing callers. Keep the isolated immediate-sale exception visible. Roll back both adapters together and retain existing guards. ADR-0011 defers M2.2 independently of seller recovery.
