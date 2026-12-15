# M6 · Deterministic game resolution

## Why

Duplicate fantasy game IDs can carry incompatible dates. The first date seen can decide which sporting game is selected.

## What Changes

- Resolve duplicate observations before ranking sporting candidates. Preserve provenance and reject unproven precedence.
- Keep ties and competing claims unresolved while allowing independent links.

## Capabilities

### New Capabilities

- `fantasy-game-resolution` — Deterministic game resolution.

### Modified Capabilities

None.

## Impact

Affected areas include match-linking preparation, comparison and diagnostics. Out of scope are player matching, database concurrency changes and automatic historical relinking.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311)
