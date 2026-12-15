# M7 · Guarded match linking

## Why

Team codes can change after matching while the existing write guard checks only saved match rows.

## What Changes

- Carry the exact mapping dependencies and season binding into transactional revalidation.
- Reject stale link and calendar writes together and preserve independent commits.

## Capabilities

### New Capabilities

- `match-link-publication` — Guarded match linking.

### Modified Capabilities

None.

## Impact

Affected areas include match-linking service, match repositories and mutations. Out of scope are schema migrations, data backfills and changes to candidate ranking.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311)
