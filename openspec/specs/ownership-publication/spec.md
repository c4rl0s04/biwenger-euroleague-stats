# Ownership publication

## Purpose

Use one publication policy with different authority for full imports and seller observations.

## Requirements

### Requirement: Scoped ownership publication

Full imports and confirmed seller departures share an ownership policy. Both SHALL validate the original scope and versions at publication and preserve newer local facts.

#### Scenario: Concurrent change on an apparent replay

- **WHEN** a season, league, membership, player key or version changes during retrieval, including a change away and back
- **THEN** the CLI reports conflict without writes or coverage even if all owner values match.

#### Scenario: Stable complete import

- **WHEN** a complete, eligible and uncontradicted roster is replayed with an unchanged baseline
- **THEN** sync certifies coverage with zero ownership writes.

#### Scenario: Confirmed departure

- **WHEN** one acknowledged acceptance is followed by a complete matching squad without the player and the original seller guard still matches
- **THEN** publication may clear only that seller, without assigning a buyer, inferring history or certifying season coverage.

#### Scenario: Stale seller guard

- **WHEN** the original player version or eligible scope no longer matches after dispatch
- **THEN** the service retains the newer state and reports persistence pending without another command.

### Requirement: Selective preflight

The pilot SHALL restrict local effects to facts proven by the observation.

#### Scenario: Offer disappears

- **WHEN** the private offer is missing, malformed, duplicated or no longer waiting
- **THEN** dispatch zero commands, retain listings and ownership and use the existing private read to refresh the view.

#### Scenario: Ambiguous command

- **WHEN** delivery is unknown even though the player is absent
- **THEN** keep the command uncertain and perform no seller clear or automatic resend.
