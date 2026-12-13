# Proposal

## Why

An isolated repair can report success when the requested step returns blocked or conflict. Track this stage 2 change in [#274](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/274).

## What Changes

Expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts.

Out of scope — changing schedules, pending semantics or full-run dependency policy.

## Capabilities

### New Capabilities

- `sync-repair-outcomes` — Expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts.

### Modified Capabilities

None.

## Impact

Review manager.ts, reporter.ts, index.ts and the sync command wrapper. Use synthetic provider inputs and disposable local storage. No schema, schedule or production operations are required.
