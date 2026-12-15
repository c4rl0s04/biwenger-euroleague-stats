# Proposal

## Why

Squad sync reads its ownership baseline after retrieval and certifies unchanged results without a final check. Either path can miss a concurrent sale.

## What Changes

Capture the original season state before retrieval and validate it before replacing ownership or certifying coverage. Allow a new complete retrieval against its own stable baseline.

Out of scope — new tables, provider commands, automatic buyer inference, changes to initial squad calculations or wider locking during network calls.

## Capabilities

### New Capabilities

- `squad-snapshot-publication` — Capture the original season state before retrieval and validate it before replacing ownership or certifying coverage. Allow a new complete retrieval against its own stable baseline.

### Modified Capabilities

None. Preserve the existing seller ownership requirements.

## Impact

Squad step, ownership repository, guarded transaction and downstream coverage tests. Preserve existing sync statuses and CLI handling.

Track this M change under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). Follow [ADR-0009](../../../../docs/decisions/0009-biwenger-provider-reconciliation.md) and the [integration brief](../../../../docs/architecture/biwenger-provider-brief.md). Implementation requires separate approval.
