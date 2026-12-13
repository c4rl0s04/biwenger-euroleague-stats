# Private bid counts for selected listings

## Purpose

Keep manual bid counts scoped to a single market snapshot and retain the existing server checks for free access.

## Requirements

### Requirement: Own listing

The application SHALL explain why an own-listing count is unavailable without requesting it.

#### Scenario: Own listing

- **WHEN** a manager selects their own listing
- **THEN** the application must explain why the count is unavailable without a request.

### Requirement: Revisit

The application SHALL reuse a successful count for the same listing within one snapshot without querying neighboring listings.

#### Scenario: Revisit

- **WHEN** a manager selects the same listing twice in one snapshot after a successful read
- **THEN** the application must reuse its count without querying neighbors.

### Requirement: Refresh

The application SHALL fetch a fresh count on demand after a refresh or failed read and ignore superseded responses.

#### Scenario: Refresh

- **WHEN** a refresh replaces the snapshot or the previous read failed
- **THEN** the application must fetch a fresh count on demand and ignore superseded responses.
