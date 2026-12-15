# Design

> Deferred under ADR-0011. This is a future option, outside the M2 and M3 release gates. Revisit only with evidence of independently stale provider reads and renewed approval.

## Context

Local versions detect overlap but cannot order remote snapshots. The current payload has no verified comparable per-player revision.

## Goals / Non-Goals

Protect committed pilot departures after restart. A crash before local commit remains M3 work. Do not infer sale history, add workers or alter public responses.

## Decisions

1. Propose a server-only record keyed by season, source league, player, seller and stable operation identity. Verify identity stability before choosing a unique constraint. Keep a scoped active lookup, confirmation time for diagnosis, evidence type, resolution state and optional comparable revision. Never store tokens, offers, full responses or a long-lived xmin. No inferred backfill from null owners.
2. Serialize on the scoped ownership row using the same lock order for both paths. After validating the original guard, commit the conditional clear and protection together. A replay of the same identity returns the existing outcome without another clear. Reject mismatched identity reuse. Read and recheck protection during guarded full publication, including no-op coverage.
3. A matching unassigned roster leaves protection active. Any contradictory assignment requires approved comparable evidence for this league, season and player, including the same seller returning. Advance the retained ordering floor with publication. Absence, elapsed time, API version and repeated reads cannot resolve a contradiction. Without an ordering source, defer the whole snapshot and require a resolution decision before rollout.
4. Deny public access. Restrict reads and writes to authorized server paths. Retain active protection and ordering floors while the season can accept writes. Require a reviewed retention and reopening policy before deletion. Emit aggregate conflicts and pending reasons only.

## Risks / Trade-offs

A single unresolved reassignment may block league coverage. Require a demonstrated legitimate acquisition path before enabling enforcement. Pause affected publications on rollback and preserve evidence. Review all other writers including immediate sales before enabling the pilot. Deploy additive storage before readers and guarded writers under a separately approved rollout plan.
