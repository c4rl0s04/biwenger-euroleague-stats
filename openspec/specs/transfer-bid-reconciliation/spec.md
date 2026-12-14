# transfer-bid-reconciliation Specification

## Purpose

Recover identifiable late bids without duplicating transfers or losing confirmed bids.

## Requirements

### Requirement: Transfer bid reconciliation

Existing board transfers bypass insertion, so bids supplied later may remain missing. The sync process SHALL reconcile verified late bids for an existing transfer while preserving known history.

#### Scenario: Late arrival

- **WHEN** a saved transfer without bids later receives identifiable bids
- **THEN** each missing bid is stored once without recreating the transfer and replay writes nothing

#### Scenario: Partial evidence

- **WHEN** a later response omits bids or supplies only a subset
- **THEN** previously confirmed bids survive

#### Scenario: Ambiguous identity

- **WHEN** a bid cannot be safely distinguished from a conflicting stored bid
- **THEN** the transfer is deferred with a reason and existing data remains intact

#### Scenario: Interrupted reconciliation

- **WHEN** a write fails within a transfer reconciliation
- **THEN** all changes for that transfer roll back

#### Scenario: Bidder amount changes

- **WHEN** the same identified bidder has conflicting amounts on an existing transfer
- **THEN** the module reports a conflict without adding or replacing bids for that transfer
