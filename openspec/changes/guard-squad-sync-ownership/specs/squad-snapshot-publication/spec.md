# Spec Delta

## Purpose

Capture the original season state before retrieval and validate it before replacing ownership or certifying coverage. Defer contradictory evidence that cannot be ordered.

## ADDED Requirements

### Requirement: Guarded coverage

Squad sync reads its ownership baseline after retrieval and certifies unchanged results without a final check. Either path can miss a concurrent sale. Squad sync SHALL validate the original consistent state after retrieval before any ownership publication or coverage certification.

#### Scenario: Seller commits first

- **WHEN** the seller clears ownership while an older roster is in flight
- **THEN** the import returns conflict, commits zero ownership changes and supplies no complete coverage.

#### Scenario: False no-op

- **WHEN** the provider matches the original state but a row changed during retrieval
- **THEN** the step reports conflict and initial squad reconstruction receives no fresh coverage from it.

#### Scenario: Scope or version changes

- **WHEN** membership, season eligibility, league, player keys or row versions change, even if the owner returns to the original value
- **THEN** the entire snapshot is rejected.

#### Scenario: Stable replay

- **WHEN** a valid complete roster is applied and then retrieved again with no intervening change
- **THEN** the replay certifies coverage with zero additional ownership writes.

#### Scenario: Import commits first

- **WHEN** an import updates the row after the seller captured its version
- **THEN** the stale seller update cannot clear the new owner.

### Requirement: Freshness across attempts

A contradictory observation SHALL preserve the last confirmed state until newer evidence is established.

#### Scenario: Lag after restart

- **WHEN** a new request repeats an old seller assignment after a confirmed departure with no comparable revision
- **THEN** the assignment is not restored and unresolved coverage is not certified.

#### Scenario: Fresh retrieval

- **WHEN** a new complete import has demonstrably newer scoped evidence and passes the baseline guard
- **THEN** only squad sync may publish the confirmed assignment.
