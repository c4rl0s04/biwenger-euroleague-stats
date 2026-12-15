# M11 · Shared market observations

## Why

Scheduled listings and the private market use the same path with different scopes and permissions. Parsing can diverge between consumers.

## What Changes

- Share proven listing fields behind the existing provider boundary. Keep coverage and private capabilities explicit per consumer.
- Retain private cache behavior, zero paid reads during sync and existing day replacement semantics.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Behavior-preserving extraction with parity tests.

## Impact

Affected areas include scheduled market reads, compatibility adapter and live bidding mapper. Out of scope are action migration, public API changes, credit consumption and new persistence.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311) · [Issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207)
