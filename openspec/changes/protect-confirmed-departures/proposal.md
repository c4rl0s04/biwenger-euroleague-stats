# Proposal

## Why

After a restart a cleared owner looks like an ordinary free player. An old provider response can restore a departed seller even when local versions match.

## What Changes

Commit a durable departure guard with the conditional clear. Enforce it during full publication and fail closed on unresolved contradictions.

## Capabilities

### New Capabilities

- `departure-protection` — Commit a durable departure guard with the conditional clear.

### Modified Capabilities

None. Preserve the existing seller confirmation and provider contracts.

## Impact

Depends on M2.1. Requires separate approval for schema, migration, access and rollout. Exclude command retries, an attempt journal, background jobs, a manual override API and buyer inference.

Track under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). See [proposed ADR-0010](../../../docs/decisions/0010-ownership-reconciliation.md). Planning only.
