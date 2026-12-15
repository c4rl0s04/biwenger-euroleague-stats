# M9 · Full-run completion reporting

## Why

A scheduled run can report success when required steps conflict or are blocked. Only a selected repair currently reports incomplete.

## What Changes

- Finish independent work and expose incomplete runs through the manager, CLI and GitHub Actions.
- **BREAKING** Full runs with required blocked or conflicting steps return exit 2. Preserve normal pending data, lock contention and failure semantics.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sync-repair-outcomes` — Full-run completion reporting.

## Impact

Affected areas include sync manager, CLI, reporter, shared sync workflow and operator runbook. Out of scope are schedule changes, automatic retries, external notifications and treating every pending feed as failure.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311)
