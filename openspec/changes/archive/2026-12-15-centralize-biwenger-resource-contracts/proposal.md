# Proposal

## Why

The private offer service parses account replies locally while the squad importer consumes raw responses. The client can turn an empty HTTP success into a synthetic acknowledgment.

## What Changes

Expose typed account, offer and squad operations through the server-only provider feature. Require verified account and league scope, classify command evidence and bound the seller request.

Out of scope — changing persistence, ownership ordering, public HTTP envelopes, credential storage, unrelated commands or packaging a standalone SDK.

## Capabilities

### New Capabilities

- `biwenger-resource-contracts` — Expose typed account, offer and squad operations through the server-only provider feature. Require verified account and league scope, classify command evidence and bound the seller request.

### Modified Capabilities

None. Preserve the existing seller ownership requirements.

## Impact

Provider client and exports, market preflight adapter, squad reader and tests. Existing legacy callers retain their current signatures.

Track this M change under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). Follow [ADR-0009](../../../../docs/decisions/0009-biwenger-provider-reconciliation.md) and the [integration brief](../../../../docs/architecture/biwenger-provider-brief.md). Implementation requires separate approval.
