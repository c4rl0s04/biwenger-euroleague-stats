## Context

[PR 89](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/89) identified repeated counter reads and confusing own-listing errors.

## Goals / Non-Goals

Reuse successful counts within a private market snapshot. Exclude prefetching, permission changes and automatic bidding.

## Decisions

Keep a component-local cache keyed by listing identity. Discard it on market refresh. Preserve server checks and abort stale reads.

## Risks / Trade-offs

fetch a fresh count on demand and ignore superseded responses.
