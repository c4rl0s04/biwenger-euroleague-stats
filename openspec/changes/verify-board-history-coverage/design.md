# Design

## Context

F5 · R6 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Independent of the match changes. The board reader stops at a cutoff or short page. Initial squads consume full history and ownership evidence.

## Goals / Non-Goals

Validate page integrity, progress, order and termination for the requested window. Exclude new event storage, changing bid identity and inferring ownership from transfers.

## Decisions

1. Validate the envelope, source scope, descending dates within and across pages, stable pagination and verified termination. Permit equal timestamps. Track offsets and repeated pages, impose a finite page budget, and treat an exhausted budget as incomplete. A short page alone does not establish a provider guarantee.
2. Only grant full-season coverage when traversal reaches the season boundary or a verified end and ownership-relevant events are accounted for. A rolling window cannot certify earlier history. Do not discard valid prior commits. Preserve payment atomicity, prediction independence and conservative late-bid behavior.

## Risks / Trade-offs

A moving offset feed may appear ordered despite gaps. To mitigate this, require a stable pagination contract or withhold coverage. Replayed pages must not duplicate effects.

## Migration Plan

Exercise routine and bootstrap separately. If proof fails, leave opening rosters and their hash untouched and report the gap. No schema changes, production operations or real provider commands are required.
