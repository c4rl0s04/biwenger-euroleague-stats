# Spec Delta

## Purpose

> Deferred under ADR-0011. This is a future option, outside the M2 and M3 release gates. Revisit only with evidence of independently stale provider reads and renewed approval.

Preserve confirmed departures when provider reads lag behind a committed sale.

## ADDED Requirements

### Requirement: Atomic departure protection

Today a nullable owner loses the reason for departure. A confirmed guarded clear SHALL commit together with scoped protection exactly once.

#### Scenario: Failure during persistence

- **WHEN** either write fails before commit
- **THEN** neither change survives and persistence stays pending without a second command.

#### Scenario: Repeated confirmation

- **WHEN** the same scoped operation is delivered twice to persistence
- **THEN** at most one protection record is created and replay never clears a later owner.

### Requirement: Ordering across restarts

Full publication SHALL preserve protected ownership until comparable scoped evidence establishes a later transition.

#### Scenario: Old seller reappears

- **WHEN** a restarted CLI sees the former seller again without proof of reacquisition
- **THEN** reject the entire snapshot without coverage or partial writes, even after repeated identical replies.

#### Scenario: Ordinary free player

- **WHEN** a complete eligible import assigns an unprotected free player and no other guard conflicts
- **THEN** publish normally without consulting unrelated seasons or leagues.

#### Scenario: Consistent absence

- **WHEN** a complete guarded import still shows the protected player unassigned
- **THEN** allow coverage while retaining protection against a later stale assignment.

#### Scenario: Proven later acquisition

- **WHEN** approved evidence orders a later acquisition for the same scope and the full roster and baseline agree
- **THEN** publish the assignment and advance the ordering evidence atomically, rejecting older observations thereafter.

#### Scenario: Evidence unavailable

- **WHEN** protection cannot be read or a different proposed owner lacks sufficient ordering evidence
- **THEN** preserve the confirmed state and withhold coverage without expiring protection.
