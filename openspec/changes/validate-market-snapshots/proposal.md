# Proposal

## Why

The last listing for a player wins even when reversing input changes the seller or price. Track this stage 2 change in [#287](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/287).

## What Changes

Validate daily listing identity before replacing the saved day.

Out of scope — live sales, bids, listing schema changes and historical cleanup.

## Capabilities

### New Capabilities

- `daily-market-snapshots` — Validate daily listing identity before replacing the saved day.

### Modified Capabilities

None.

## Impact

Review biwenger-market/prepare.ts and daily listing comparison and persistence. Use synthetic provider inputs and disposable local storage. No schema, schedule or production operations are required.
