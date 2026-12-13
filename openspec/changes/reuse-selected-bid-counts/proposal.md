## Why

[PR 89](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/89) identified repeated counter reads and confusing own-listing errors.

## What Changes

Reuse successful counts within a private market snapshot. Exclude prefetching, permission changes and automatic bidding.

## Capabilities

### New Capabilities

- reuse-selected-bid-counts — Reuse successful counts within a private market snapshot. Exclude prefetching, permission changes and automatic bidding.

### Modified Capabilities

None.

## Impact

Keep a component-local cache keyed by listing identity. Discard it on market refresh. Preserve server checks and abort stale reads.
