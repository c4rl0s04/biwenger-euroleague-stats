# M5 · Authority for destructive replacement

## Why

A syntactically valid subset can remove league members or listings and shrink the baseline used for squad replacement.

The first implementation in [#315](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/315) has no production path to verified membership. It blocks every normal squad publication. Verifying the manager list alone would still leave each manager's player list unchecked for omissions.

## What Changes

- Establish separate coverage rules for league standings, each manager's squad and scheduled sales. Record evidence and unresolved assumptions for each endpoint.
- Require ordinary publication and idempotent replay through production adapters without injected coverage before merging #315.

- Classify coverage for the requested league, season, manager and market day before interpreting absence.
- Retain the complete affected projection when removal lacks proof. Prevent dependent ownership and opening roster certification.

## Capabilities

### New Capabilities

- `snapshot-coverage` — Authority for destructive replacement.

### Modified Capabilities

None.

## Impact

Affected areas include membership, squad prerequisites, daily market snapshots and isolated repairs. Out of scope are new database markers, guessing coverage from counts and changes to private seller recovery.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311) · [Issue 207](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/207)
