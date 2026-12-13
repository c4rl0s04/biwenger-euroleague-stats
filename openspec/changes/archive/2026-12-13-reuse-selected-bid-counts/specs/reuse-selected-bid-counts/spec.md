## ADDED Requirements

### Requirement: Own listing

The application SHALL explain why the count is unavailable without a request.

#### Scenario: Own listing

- **WHEN** a manager selects their own listing
- **THEN** the application must explain why the count is unavailable without a request.

### Requirement: Revisit

The application SHALL reuse its count without querying neighbors.

#### Scenario: Revisit

- **WHEN** a manager selects the same listing twice in one snapshot after a successful read
- **THEN** the application must reuse its count without querying neighbors.

### Requirement: Refresh

The application SHALL fetch a fresh count on demand and ignore superseded responses.

#### Scenario: Refresh

- **WHEN** a refresh replaces the snapshot or the previous read failed
- **THEN** the application must fetch a fresh count on demand and ignore superseded responses.
