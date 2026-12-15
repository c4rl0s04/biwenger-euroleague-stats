# Spec Delta

## Purpose

Carry the exact mapping dependencies and season binding into transactional revalidation.

## ADDED Requirements

### Requirement: Guarded match linking

Team codes can change after matching while the existing write guard checks only saved match rows. The writer SHALL publish a match and its associated schedule changes only while the scoped season, team bindings and match claims used by the proposal still hold.

#### Scenario: Changed dependency

- **WHEN** team 1 maps to A during comparison and C before publication for A versus B
- **THEN** the affected transaction reports conflict with zero committed changes to links or schedule.

#### Scenario: New competing claim

- **WHEN** a different link claims the same official game after comparison
- **THEN** the newer claim survives and retry requires a fresh comparison.

#### Scenario: Stable bindings

- **WHEN** all dependencies still agree and only an unrelated team changed
- **THEN** the valid link can commit once and replay preserves final sporting scores and fantasy points.

#### Scenario: Atomic rollback

- **WHEN** calendar publication fails after creating the link
- **THEN** the link and schedule changes roll back together.
