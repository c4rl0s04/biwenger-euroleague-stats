# Proposal

## Why

The CLI and market service independently decide when ownership may change. The squad writer depends on a sync-specific comparison type.

## What Changes

Move full replacement and conditional seller departure behind one server-only ownership boundary. Keep separate evidence requirements and caller-specific results.

## Capabilities

### New Capabilities

- `ownership-publication` — Move full replacement and conditional seller departure behind one server-only ownership boundary.

### Modified Capabilities

None. Preserve the existing seller confirmation and provider contracts.

## Impact

Squad sync, market acceptance and their repositories. Build on #302 before splitting out its comparison logic. Exclude new storage, changes to immediate sale behavior, other commands and HTTP changes.

Track under [issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207). See [proposed ADR-0010](../../../../docs/decisions/0010-ownership-reconciliation.md). Planning only.
