# Proposal

## Why

Repeated fixture IDs can produce competing updates against one saved baseline and alternate results on replay. Track this stage 2 change in [#276](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/276).

## What Changes

Resolve fixture identity before comparison and reject contradictory candidates atomically.

Out of scope — changing completion rules or database keys.

## Capabilities

### New Capabilities

- `tournament-fixture-identity` — Resolve fixture identity before comparison and reject contradictory candidates atomically.

### Modified Capabilities

None.

## Impact

Review biwenger-tournaments preparation, compare.ts and persistence. Use synthetic provider inputs and disposable local storage. No schema, schedule or production operations are required.
