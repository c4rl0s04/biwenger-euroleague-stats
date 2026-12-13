# Seller ownership after offer acceptance

## Purpose

Confirm a single incoming offer against the current manager account and keep seller departure, guarded local persistence and transfer history distinct.

## Requirements

### Requirement: Invalid preflight

The application SHALL send no acceptance when a preflight check fails.

#### Scenario: Invalid preflight

- **WHEN** the live actor, player, offer or writable season check fails
- **THEN** the application must send no acceptance.

### Requirement: Departure

The application SHALL report departure only after a fresh roster read for the same seller confirms absence. It SHALL clear local ownership only when season, owner and row version still match.

#### Scenario: Departure

- **WHEN** the same seller roster no longer contains the player after an acknowledged command
- **THEN** the application must report departure and clear ownership only on a matching row version.

### Requirement: Uncertain outcome

The application SHALL preserve the latest stored state on reconciliation failure, distinguish pending work and never resend the command automatically.

#### Scenario: Uncertain outcome

- **WHEN** confirmation fails or a newer write prevents persistence
- **THEN** the application must preserve the latest stored state, distinguish pending work and never resend the command automatically.
