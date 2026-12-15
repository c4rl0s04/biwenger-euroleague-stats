# Spec Delta

## ADDED Requirements

### Requirement: Scheduled snapshot validation

A failed HTTP 200 envelope can still deactivate a manager or erase a market day because both readers accept nested data alone. Scheduled membership and listing reads SHALL reject explicit failure or contradictory scope before comparison and leave dependent coverage unverified.

#### Scenario: Failed response with plausible data

- **WHEN** an HTTP 200 response contains success false, a non-null provider error or a conflicting status alongside valid standings or sales
- **THEN** the affected step fails without publishing, marking coverage or replacing the saved membership or market day.

#### Scenario: Cascading ownership loss

- **WHEN** two active managers exist, the second owns a player and a failed standings response lists only the first
- **THEN** both memberships and the original owner survive and dependent roster replacement is blocked.

#### Scenario: Legacy success

- **WHEN** a supported response omits optional success metadata and contains valid data for the intended scope
- **THEN** it reaches the existing coverage and duplicate checks.

#### Scenario: Scope mismatch

- **WHEN** a response explicitly identifies a different league or season
- **THEN** no data from it is published even if the rows otherwise validate.
