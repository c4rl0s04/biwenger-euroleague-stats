# Design

## Context

F2 · R3, R8 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Independent of M4–M5. Match preparation currently keeps the first date for a repeated ID.

## Goals / Non-Goals

Resolve duplicate observations before ranking sporting candidates. Preserve provenance and reject unproven precedence. Exclude player matching, database concurrency changes and automatic historical relinking.

## Decisions

1. Extract a pure resolver receiving season, canonical round, original source IDs, game IDs, mapped team pairs and kickoff dates. Group before ranking. Reject inconsistent teams. Resolve conflicting dates only with a documented priority applicable to kickoff time. No such priority is assumed.
2. For unambiguous observations preserve the existing home and away order, round preference and date distance. Reject ties, competing new claims and conflicts with existing links. Preserve independent valid units when the current validation permits. Return reasons without provider payloads.

## Risks / Trade-offs

More ambiguous games may remain pending. To mitigate this, count them and keep existing links intact. A source ID has no revision semantics.

## Migration Plan

Compare both input permutations in replay. Disable disputed publication if the resolver diverges. Do not rewrite past rounds. No schema changes, production operations or real provider commands are required.
