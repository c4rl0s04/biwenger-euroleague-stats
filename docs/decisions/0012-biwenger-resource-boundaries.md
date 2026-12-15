---
title: 'ADR-0012: Biwenger and EuroLeague reconciliation'
description: Resolve identities and field authority across providers before comparing projections with stored data.
audience:
  - maintainer
  - contributor
  - agent
status: active
---

# ADR-0012: Biwenger and EuroLeague reconciliation

- **Status:** proposed
- **Date:** 2026-12-15
- **Supersedes:** none

## Context

The [seller pilot](../../openspec/specs/seller-offer-recovery/spec.md) established single dispatch and guarded ownership updates. The [L2 inventory](../architecture/biwenger-resources.md) shows that the same market endpoint supports a scheduled snapshot and a private view. The two consumers have different authority to update local data.

The [pipeline](../../src/lib/sync/pipeline.ts) also combines fantasy identities with sporting records. Team and player mapping and match selection currently live in sync modules. Two sources can describe the same game under different identifiers, dates and round labels. An unmatched observation must not corrupt an established link.

## Decision

Propose these boundaries for [stage 5C](../consolidation-roadmap.md#stage-5c-provider-reconciliation).

1. Keep [Biwenger](../../src/features/provider/server.ts) and [EuroLeague Advanced API](../../src/lib/api/euroleague/client.ts) as independent server-side adapters. Neither client calls the other or accesses application tables. Group typed reads and commands by resource behind its public server entry point. The provider owns paths, wire formats, validation and error classification. Keep credential selection and permissions explicit. Normalized observations carry the available scope, source, coverage and observation time. Unknown coverage stays unknown.
2. Resolve identity and authority in domain modules outside both adapters and sync. Use scoped identifiers, validated mappings and normalized observations. Retain the evidence for each selected field. Preserve unresolved and conflicting outcomes explicitly. Skip cross-provider matching for resources with no such dependency.
3. Let each resource own comparisons shared by actual consumers. Compare normalized observations with a scoped local baseline without performing I/O. Return a proposed change, unchanged result, conflict or insufficient evidence. Only complete authoritative coverage can justify removal by absence within that coverage. A specific confirmed departure may clear just the original seller under the existing guard.
4. Keep eligibility, command intent and proof of success in the application service. Sync coordinates batch reads and publication. A private action dispatches at most once per attempt. Recovery can only read within its budget and original scope. An ambiguous result stays uncertain unless the specific operation can be verified.
5. Repositories apply only authorized changes against the expected scope and version. On conflict preserve newer state and require fresh evidence. Refresh affected private views after publication. Keep private data transient unless a local projection has a defined owner and purpose.

Sync selects scope, orders dependencies, requests inputs, invokes the two decisions and coordinates publication and diagnostics. It may read persisted prerequisites before matching. Keep transport, matching rules, field precedence, comparison and SQL in their owning modules. See the [flow and verification cases](../architecture/data-and-sync.md#l2-provider-reconciliation).

## Agreed sync criteria

The owner selected these outcomes for the [stage 6 proposals](../consolidation-roadmap.md#stage-6-sync-proposals). Implementation and rollout remain separate decisions.

- An explicit failure invalidates the response even when nested rows look plausible. A destructive replacement requires verified complete coverage for the affected scope. Preserve the previous state when proof is absent. Neither repeated observations nor row counts establish coverage.
- Keep contradictory kickoff dates unresolved without a documented priority applicable to that field. Preserve existing links and compare the same observations in both orders. Recheck the relevant team mappings and competing claims before publication.
- Require verified board ordering, stable page progress and a proven terminal boundary for the requested interval. Partial history cannot certify the entire season or authorize opening roster reconstruction.
- Complete independent work after a required step blocks or conflicts. Report incomplete, annotate CI and propagate exit 2. Expected pending data alone remains nonfatal. Preserve ordinary lock contention 75, hard failure 1 and existing selected repair semantics.

## Consequences

The market can share listing identity and parsing while a private selection cannot replace a market day. A count cannot prove an individual bid. A board event remains necessary for transfer history. Reuse requires tests for both consumers, including incomplete data, wrong scope, replay and concurrent change.

Keep [ADR-0011](0011-defer-departure-protection.md) in force. A local version check protects overlapping writes. It cannot establish the freshness of a later independent provider response. This proposal introduces no storage, permissions, background work or public API. Migrate one consumer at a time and roll back by restoring its previous adapter without replaying commands.

## Alternatives considered

- Combining two clients in one adapter couples private fantasy operations to sporting availability.
- Matching within a database writer hides conflicts until publication and makes the same decisions hard to reuse outside sync.
- Per-action reconcilers duplicate identity and comparison rules across consumers.
- A universal command runner would obscure differences between a paid read, a roster update and an offer decision.
- Moving every provider response into PostgreSQL would create private projections with no established authority or retention policy.
