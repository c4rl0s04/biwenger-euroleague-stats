# Spec Delta

## ADDED Requirements

### Requirement: Full-run completion reporting

A scheduled run can report success when required steps conflict or are blocked. Only a selected repair currently reports incomplete. A full run with any required blocked or conflicting step SHALL finish independent work, report incomplete and exit 2 unless a hard failure takes precedence. CI SHALL surface the incomplete result.

#### Scenario: Independent progress

- **WHEN** A conflicts, dependent B is blocked and independent C commits
- **THEN** C finishes, the summary identifies A and B with safe reasons and actual committed counts, no success message is emitted and the job exposes exit 2.

#### Scenario: Expected pending data

- **WHEN** future fixtures have no statistics and every required step otherwise succeeds
- **THEN** the run reports pending scope and exits zero.

#### Scenario: Failure precedence

- **WHEN** a required conflict and a hard failure occur in the same run
- **THEN** exit 1 takes precedence and previously committed units remain visible.

#### Scenario: Existing outcomes

- **WHEN** lock acquisition fails through contention or an explicitly selected repair conflicts
- **THEN** the ordinary lock exit remains 75 and the isolated conflict remains 2.
