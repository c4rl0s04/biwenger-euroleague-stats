---
title: 'ADR-0012: Biwenger resource boundaries'
description: Share provider contracts and resource decisions while keeping operation evidence explicit.
audience:
  - maintainer
  - contributor
  - agent
status: active
---

# ADR-0012: Biwenger resource boundaries

- **Status:** proposed
- **Date:** 2026-12-15
- **Supersedes:** none

## Context

The [seller pilot](../../openspec/specs/seller-offer-recovery/spec.md) established single dispatch and guarded ownership updates. The [L2 inventory](../architecture/biwenger-resources.md) shows that the same market endpoint supports a scheduled snapshot and a private view. The two consumers have different authority to update local data.

## Decision

Propose these boundaries for [stage 5C](../consolidation-roadmap.md#stage-5c-biwenger-resource-boundaries).

1. Keep the existing server-only provider. Group typed reads and commands by resource behind its public server entry point. The provider owns paths, wire formats, validation and error classification. Keep credential selection and permissions explicit. Normalized observations carry the available scope, source, coverage and observation time. Unknown coverage stays unknown.
2. Let each resource own comparisons shared by actual consumers. Compare normalized observations with a scoped local baseline without performing I/O. Return a proposed change, unchanged result, conflict or insufficient evidence. Only complete authoritative coverage can justify removal by absence within that coverage. A specific confirmed departure may clear just the original seller under the existing guard.
3. Keep eligibility, command intent and proof of success in the application service. Sync coordinates batch reads and publication. A private action dispatches at most once per attempt. Recovery can only read within its budget and original scope. An ambiguous result stays uncertain unless the specific operation can be verified.
4. Repositories apply only authorized changes against the expected scope and version. On conflict preserve newer state and require fresh evidence. Refresh affected private views after publication. Keep private data transient unless a local projection has a defined owner and purpose.

## Consequences

The market can share listing identity and parsing while a private selection cannot replace a market day. A count cannot prove an individual bid. A board event remains necessary for transfer history. Reuse requires tests for both consumers, including incomplete data, wrong scope, replay and concurrent change.

Keep [ADR-0011](0011-defer-departure-protection.md) in force. A local version check protects overlapping writes. It cannot establish the freshness of a later independent provider response. This proposal introduces no storage, permissions, background work or public API. Migrate one consumer at a time and roll back by restoring its previous adapter without replaying commands.

## Alternatives considered

- Per-action reconcilers duplicate identity and comparison rules across consumers.
- A universal command runner would obscure differences between a paid read, a roster update and an offer decision.
- Moving every provider response into PostgreSQL would create private projections with no established authority or retention policy.
