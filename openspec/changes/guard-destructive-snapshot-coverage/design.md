# Design

## Context

F1 · R2, R11 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Build on M4. The current active member list determines which rosters count as complete. Market replacement deletes omitted rows for one season and day.

## Goals / Non-Goals

Classify coverage for the requested league, season and market day before interpreting absence. Exclude new database markers, guessing coverage from counts and changes to private seller recovery.

## Decisions

1. Have adapters describe scope and coverage separately from row validity. Accept a documented complete snapshot or verified full traversal for that exact scope. Explicit partial flags, absent proof, a mismatched day or an unresolvable rollover cannot support removal. Repetition and size thresholds are insufficient.
2. Compare against the baseline. If removal lacks proof, block the entire replacement and withhold downstream certification. For isolated squad repair, require fresh verified membership or trustworthy existing scope evidence. A single stored member is insufficient. Preserve the existing transaction recheck and daily duplicate rules.

## Risks / Trade-offs

Absence of a completeness guarantee can delay genuine departures. To mitigate this, report which evidence is missing and verify a full replacement with synthetic controls.

## Migration Plan

Enable each resource independently after its positive and negative controls pass. On rollback retain rows and withhold unverifiable replacements. No schema changes, production operations or real provider commands are required.
