# Design

## Context

Rollout depends on centralize-biwenger-resource-contracts and guard-squad-sync-ownership. Use synthetic evidence for standalone tests. A player's absence does not prove which offer caused it.

## Goals / Non-Goals

Recover a single incoming offer by authenticated reads. Preserve distinct command, departure, persistence and history outcomes without repeating the sale.

Excluded work — automatic resubmission, an unauthenticated recovery endpoint, persistent jobs, changes to API envelopes, immediate sales, other market operations or a UI redesign.

## Decisions

1. Keep initial acceptance separate from recovery. Capture the original scoped seller and row version before sending. On uncertainty, use existing authenticated account reads to inspect the specific offer and squad. Revalidate identity and season each time. Recovery has no command capability. If offer-specific evidence is unavailable, preserve uncertainty.
2. Only a verified acknowledgment and complete matching roster proving absence permit a guarded clear. If the original guard is missing or stale, keep persistence pending and delegate to fresh guarded sync. Never mint a new guard from stale evidence. A subsequent read may report an already confirmed result without writing again.
3. Retain existing route fields and error codes. Use private read services and the existing notice to distinguish outstanding checks. Refresh affected private views after local commit. Keep history pending until a matching board event. A restart without trustworthy attempt evidence falls back to guarded sync, never inferred success.

## Risks / Trade-offs

Delayed evidence can leave a manager waiting. Use bounded reads and explicit pending guidance. If the existing interface cannot safely correlate recovery, stop before adding an API or storage contract and request review. Disable the recovery affordance on rollback without sending commands.

## Migration Plan

First reproduce the current behavior against stubbed provider traffic and disposable local data. Verify the scenarios below the affected application boundary and through the real consumer. Keep existing external contracts. Do not change production settings, schedules, credentials or schema.
