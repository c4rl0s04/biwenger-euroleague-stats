# tournament-completion Specification

## Purpose

Derive tournament completion from reliable evidence and preserve confirmed scores.

## Requirements

### Requirement: Tournament completion

A single nonzero score can close a tournament while two zero scores can look absent. The sync process SHALL respect explicit tournament and fixture states and require sufficient evidence for inferred completion.

#### Scenario: Explicit status

- **WHEN** the tournament is explicitly active despite scores, or explicitly finished despite missing scores
- **THEN** the explicit status is retained

#### Scenario: Open fixture

- **WHEN** inference depends on an active or postponed fixture with two scores
- **THEN** the tournament remains active

#### Scenario: Incomplete evidence

- **WHEN** there is no terminal evidence and fixtures are empty or one score is missing
- **THEN** the tournament remains active and valid stored scores survive

#### Scenario: Zero scores

- **WHEN** all fixtures are explicitly finished including a 0–0 result and the tournament has no explicit state
- **THEN** the tournament finishes and both zeros are retained
