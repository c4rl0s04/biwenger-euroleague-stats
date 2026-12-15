# M4 · Scheduled snapshot validation

## Why

A failed HTTP 200 envelope can still deactivate a manager or erase a market day because both readers accept nested data alone.

## What Changes

- Validate the envelope and requested scope before preparing either snapshot. Reject explicit failure even with plausible rows.
- Stop affected publication and coverage while preserving successful legacy shapes and legitimate empty sales.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `biwenger-resource-contracts` — Scheduled snapshot validation.

## Impact

Affected areas include biwenger-users, biwenger-market and provider read contracts. Out of scope are snapshot completeness policy, private commands and other resources.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311) · [Issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207)
