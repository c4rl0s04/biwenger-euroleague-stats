---
title: Architecture Decision Records
description: Index of durable engineering decisions and their consequences.
audience:
  - contributor
  - maintainer
  - agent
status: active
---

# Architecture decision records

- [ADR-0001: Layered request architecture](0001-layered-request-architecture.md)
- [ADR-0002: Boundary-first TypeScript adoption](0002-boundary-first-typescript.md)
- [ADR-0003: Guarded idempotent sync pipeline](0003-guarded-idempotent-sync.md)
- [ADR-0004: Single-source declarative synchronization](0004-single-source-declarative-sync.md)
- [ADR-0005: Season-scoped domain model](0005-season-scoped-domain-model.md)
- [ADR-0006: Encrypted personal provider credentials](0006-encrypted-personal-provider-credentials.md)
- [ADR-0007: Server-only database access](0007-server-only-database-access.md)
- [ADR-0008: Semantic theme preferences](0008-semantic-theme-preferences.md)
- [ADR-0009: Shared Biwenger contracts and guarded reconciliation](0009-biwenger-provider-reconciliation.md) — partially superseded by ADR-0011.
- [ADR-0010: Shared ownership reconciliation and durable departure evidence](0010-ownership-reconciliation.md) — partially superseded by ADR-0011.
- [ADR-0011: Defer durable departure protection](0011-defer-departure-protection.md) — accepted.
- [ADR-0012: Biwenger and EuroLeague reconciliation](0012-biwenger-resource-boundaries.md) — proposed.

Create future decisions from the [ADR template](adr-template.md). ADRs are append-only records:
supersede an accepted decision with a new ADR instead of rewriting its historical context.
