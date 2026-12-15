# Proposal

## Why

The seller path already verifies departure and conditionally clears ownership. A lost acknowledgment or delayed read still leaves a manager unsure whether another attempt is safe.

## What Changes

Recover a single incoming offer by authenticated reads. Preserve distinct command, departure, persistence and history outcomes without repeating the sale.

Out of scope — automatic resubmission, an unauthenticated recovery endpoint, persistent jobs, changes to API envelopes, immediate sales, other market operations or a UI redesign.

## Capabilities

### New Capabilities

- `seller-offer-recovery` — Recover a single incoming offer by authenticated reads. Preserve distinct command, departure, persistence and history outcomes without repeating the sale.

### Modified Capabilities

None. Preserve the existing seller ownership requirements.

## Impact

Market command service, private read path, ownership repository, lineup notice and route tests. Extend the existing confirm-seller-ownership guarantees without replacing them.

Track this M change under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). Follow [ADR-0009](../../../docs/decisions/0009-biwenger-provider-reconciliation.md) and the [integration brief](../../../docs/architecture/biwenger-provider-brief.md). Implementation requires separate approval.
