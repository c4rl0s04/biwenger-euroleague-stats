## Why

[Issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207) covers stale ownership after accepting an offer. The old flow clears the supplied player on command success.

## What Changes

Confirm seller departure for one incoming offer. Exclude buyer assignment, history insertion, schema changes and automatic retries.

## Capabilities

### New Capabilities

- confirm-seller-ownership — Confirm seller departure for one incoming offer. Exclude buyer assignment, history insertion, schema changes and automatic retries.

### Modified Capabilities

None.

## Impact

Keep credential scope and the existing response envelope. Use fresh private reads before and after the single PUT. Guard the seller update by season, owner and row version. Report local persistence and history separately.
