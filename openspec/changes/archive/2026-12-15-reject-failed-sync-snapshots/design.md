# Design

## Context

F1 · R1 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Start independently. The provider client parses HTTP 200 into an unknown payload. The scheduled squad reader already checks the outer envelope.

## Goals / Non-Goals

Validate the envelope and requested scope before preparing either snapshot. Reject explicit failure even with plausible rows. Exclude snapshot completeness policy, private commands and other resources.

## Decisions

1. Apply a common envelope check at the scheduled resource boundary before standings or sales parsing. Recognize compatible absent flags. Reject non-success status, non-null errors, explicit failure and conflicting scope. Never coerce malformed lists to empty.
2. Keep resource-specific shape rules. Propagate a sanitized retrieval or preparation failure through the current manager. This avoids an incompatible change to all generic GET consumers.

## Risks / Trade-offs

A previously unseen success variant may be rejected. To mitigate this, retain the last good scope, add a redacted fixture and verify the variant before relaxing validation.

## Migration Plan

Deploy both readers together. If incompatible, pause the affected replacement and retain stored data. No schema changes, production operations or real provider commands are required.
