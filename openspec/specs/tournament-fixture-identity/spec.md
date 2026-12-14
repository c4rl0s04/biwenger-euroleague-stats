# tournament-fixture-identity Specification

## Purpose

Publish consistent fixture updates across repeated tournament imports.

## Requirements

### Requirement: Tournament fixture identity

Repeated fixture IDs can produce competing updates against one saved baseline and alternate results on replay. The sync process SHALL resolve fixture identity before comparison and reject contradictory candidates atomically.

#### Scenario: Equivalent duplicates

- **WHEN** two equivalent fixtures share a storage identity
- **THEN** at most one update is proposed and replay writes nothing

#### Scenario: Contradiction

- **WHEN** the same scoped fixture has two different home scores in either order
- **THEN** the affected tournament reports a conflict and its saved rows remain unchanged across repeated runs

#### Scenario: Scope isolation

- **WHEN** the same provider ID occurs in distinct supported storage scopes
- **THEN** each scope retains its own result without cross-scope updates
