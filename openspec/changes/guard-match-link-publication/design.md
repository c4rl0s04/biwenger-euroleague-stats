# Design

## Context

F3 · R4, R10 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Can start against the current match proposal. Integrate with M6 before releasing both. The existing lock covers matches but excludes the team mapping decision.

## Goals / Non-Goals

Carry the exact mapping dependencies and season binding into transactional revalidation. Exclude schema migrations, data backfills and changes to candidate ranking.

## Decisions

1. Include the scoped season binding, exact mapping pairs and affected round and game claims in the expected state. Within one transaction protect these inputs against changes through commit using deterministic lock order. Re-read and compare before any writes. Refuse missing, changed or reassigned bindings.
2. Apply links and schedule changes together. Report zero rejected commits on conflict. Recompute from fresh state on a new run. Avoid a global mapping version which would reject unrelated team updates. Keep provider reads outside locks.

## Risks / Trade-offs

Additional locks can contend with mapping refresh. To mitigate this, exercise two sessions in both orders, including rollback, unrelated rows and lock release.

## Migration Plan

Deploy the guard before broadening publication. If contention prevents rollout, pause link publication and retain verified rows. No schema changes, production operations or real provider commands are required.
