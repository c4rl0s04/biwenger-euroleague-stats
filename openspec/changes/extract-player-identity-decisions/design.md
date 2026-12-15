# Design

## Context

R8–R10, R12 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Structural change after identity guard regressions pass. Profile preview and game ingestion have intentionally different matching evidence.

## Goals / Non-Goals

Extract pure profile and box score identity decisions behind one domain boundary with explicit policies. Exclude new matching heuristics, changing thresholds, historic repairs and provider HTTP changes.

## Decisions

1. Move shared normalization and decision functions from euroleague-master-data into a server-side domain module independent of HTTP and SQL. Pass season, candidates, code ownership and caller policy explicitly. Preserve current policy differences, including stricter game matching.
2. Keep state reads and transaction revalidation in repositories. Compare decisions, unresolved reasons and proposed writes for both consumers. Do not generalize to a single permissive matching strategy.

## Risks / Trade-offs

An extraction may weaken the game rule. To mitigate this, require preview and game parity on duplicate surnames, team changes, code collisions and newly mapped players.

## Migration Plan

Switch one caller at a time after fixture parity. Revert the affected adapter without publishing twice. No schema changes, production operations or real provider commands are required.
