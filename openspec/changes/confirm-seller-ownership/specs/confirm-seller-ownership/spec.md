## ADDED Requirements

### Requirement: Invalid preflight

The application SHALL send no acceptance.

#### Scenario: Invalid preflight

- **WHEN** the live actor, player, offer or writable season check fails
- **THEN** the application must send no acceptance.

### Requirement: Departure

The application SHALL report departure and clear ownership only on a matching row version.

#### Scenario: Departure

- **WHEN** the same seller roster no longer contains the player after an acknowledged command
- **THEN** the application must report departure and clear ownership only on a matching row version.

### Requirement: Uncertain outcome

The application SHALL preserve the latest stored state, distinguish pending work and never resend the command automatically.

#### Scenario: Uncertain outcome

- **WHEN** confirmation fails or a newer write prevents persistence
- **THEN** the application must preserve the latest stored state, distinguish pending work and never resend the command automatically.
