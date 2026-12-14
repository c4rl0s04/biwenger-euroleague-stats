# sync-repair-outcomes Specification

## Purpose

Make isolated repair outcomes actionable for operators and automation.

## Requirements

### Requirement: Sync repair outcomes

An isolated repair can report success when the requested step returns blocked or conflict. The sync process SHALL expose an incomplete repair with a nonzero exit, a safe reason and confirmed write counts.

#### Scenario: Blocked selection

- **WHEN** an explicitly selected step lacks a prerequisite or returns blocked
- **THEN** the run reports incomplete, names the step and reason, reports only committed changes and exits nonzero without a success message

#### Scenario: Concurrent write

- **WHEN** the selected repair encounters a changed baseline
- **THEN** the newer rows survive and the wrapper propagates an unsuccessful conflict with zero rejected writes counted as committed

#### Scenario: Routine outcomes

- **WHEN** the selected step completes with no work, unchanged data or a committed update
- **THEN** the exit is zero and the committed count matches storage

#### Scenario: Compatibility

- **WHEN** a routine run encounters lock contention or a hard failure
- **THEN** the respective exits remain 75 and 1

#### Scenario: Full run

- **WHEN** one step blocks in a full run
- **THEN** independent steps can still run and dependent steps respect prerequisites
