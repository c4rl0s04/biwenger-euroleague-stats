# seller-offer-recovery Specification

## Purpose

Recover a single incoming offer by authenticated reads. Preserve distinct command, departure, persistence and history outcomes without repeating the sale.

## Requirements

### Requirement: Read-only reconciliation

The seller path already verifies departure and conditionally clears ownership. A lost acknowledgment or delayed read still leaves a manager unsure whether another attempt is safe. Recovery SHALL use authenticated reads only and preserve uncertainty without specific evidence.

#### Scenario: Lost response

- **WHEN** the first attempt loses the acknowledgment and the player later disappears without proof for this offer
- **THEN** recovery sends zero commands, preserves local state and does not report confirmed acceptance.

#### Scenario: Wrong scope

- **WHEN** the active account, league or season differs on recovery
- **THEN** no private result crosses accounts and no ownership write occurs.

#### Scenario: Delayed departure

- **WHEN** acceptance is acknowledged but the player is still present or the roster is incomplete
- **THEN** departure and persistence remain pending without another acceptance.

#### Scenario: Explicit rejection

- **WHEN** the provider rejects the acceptance
- **THEN** the seller sees failure and recovery cannot turn unrelated roster changes into success.

### Requirement: Guarded seller publication

The seller pilot SHALL separate local persistence from departure and board history.

#### Scenario: Confirmed departure

- **WHEN** a matching acknowledgment and fresh complete account read prove departure and the original seller guard matches
- **THEN** only that seller is cleared, affected private views refresh and history remains pending until matching board evidence.

#### Scenario: Concurrent update

- **WHEN** the original version is lost or another owner has been saved
- **THEN** the newer row survives, the user sees pending persistence and no buyer or transfer is invented.

#### Scenario: Repeated recovery

- **WHEN** a confirmed departure is checked again after the local clear
- **THEN** no duplicate mutation, ownership write or history entry occurs.
