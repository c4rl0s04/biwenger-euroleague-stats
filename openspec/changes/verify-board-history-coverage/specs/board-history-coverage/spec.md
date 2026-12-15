# Spec Delta

## Purpose

Validate page integrity, progress, order and termination for the requested window.

## ADDED Requirements

### Requirement: Verified board history

The first event before the cutoff ends processing even if later items are in scope. A short page alone may leave historical coverage unproven. The importer SHALL certify season history only after verifying order, page progress, complete traversal and ownership-relevant event coverage. Unverified history SHALL NOT authorize opening roster reconstruction.

#### Scenario: Unordered cutoff

- **WHEN** a page presents timestamps 100 and 300 in that order around cutoff 200
- **THEN** the import does not claim complete coverage or replace the opening roster based on the prefix.

#### Scenario: Loop or interrupted retrieval

- **WHEN** a full page repeats, the cursor stops advancing or the next request fails
- **THEN** the scan terminates within its bound without a full-season marker and replay does not duplicate committed events.

#### Scenario: Complete scan

- **WHEN** ordered pages with equal timestamps and a verified terminal boundary cover the season and all ownership events are accounted for
- **THEN** season coverage is available for that season only and identical replay adds no rows.

#### Scenario: Partial window

- **WHEN** a routine scan stops after seven days before reaching season start or has unresolved ownership actors
- **THEN** no full-season coverage is issued even if independent payments were applied.

#### Scenario: Independent ambiguity

- **WHEN** only a prediction is ambiguous and transfer coverage is independently complete
- **THEN** the prediction is retained without invalidating proven transfer coverage.
