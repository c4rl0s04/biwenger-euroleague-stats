# Proposal

## Why

A single nonzero score can close a tournament while two zero scores can look absent. Track this stage 2 change in [#275](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/275).

## What Changes

Respect explicit tournament and fixture states and require sufficient evidence for inferred completion.

Out of scope — fixture identity, duplicate resolution and historical backfills.

## Capabilities

### New Capabilities

- `tournament-completion` — Respect explicit tournament and fixture states and require sufficient evidence for inferred completion.

### Modified Capabilities

None.

## Impact

Review biwenger-tournaments/prepare.ts and status persistence. Use synthetic provider inputs and disposable local storage. No schema, schedule or production operations are required.
