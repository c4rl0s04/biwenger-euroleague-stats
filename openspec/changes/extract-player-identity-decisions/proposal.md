# M10 · Player identity extraction

## Why

Player mapping decisions live inside sync and depend on the caller’s evidence. Reuse must retain stricter game matching.

## What Changes

- Extract pure profile and box score identity decisions behind one domain boundary with explicit policies.
- Keep preview, game publication and transaction rechecks equivalent on the same fixtures.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Behavior-preserving extraction with parity tests.

## Impact

Affected areas include EuroLeague master data, mapping preview and game ingestion. Out of scope are new matching heuristics, changing thresholds, historic repairs and provider HTTP changes.

[L2 audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311)
