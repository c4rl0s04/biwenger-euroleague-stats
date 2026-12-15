# Spec Delta

## Purpose

Classify coverage for the requested league, season and market day before interpreting absence.

## ADDED Requirements

### Requirement: Authority for destructive replacement

A syntactically valid subset can remove league members or listings and shrink the baseline used for squad replacement. Absence SHALL justify destructive replacement only for a complete authoritative observation of the exact scope. A failed membership decision SHALL NOT certify downstream ownership coverage.

#### Scenario: Partial membership

- **WHEN** a subset omits an active manager and completeness cannot be established
- **THEN** the membership snapshot is retained, the step reports blocked and dependent ownership and opening roster coverage are withheld.

#### Scenario: Partial market

- **WHEN** a private listing, partial page or unknown coverage would remove a listing
- **THEN** the saved day remains intact and no replacement is reported.

#### Scenario: Verified empty day

- **WHEN** the authoritative scheduled source confirms complete empty sales for a single league and market day
- **THEN** only that day is cleared and replay commits no changes.

#### Scenario: Verified departure

- **WHEN** a complete league snapshot confirms a manager has left
- **THEN** only the intended membership is deactivated and a fresh squad comparison uses the verified scope.

#### Scenario: Boundary crossing

- **WHEN** retrieval spans 05:00 Madrid and the response cannot be attributed to one trading day
- **THEN** neither day is replaced.
