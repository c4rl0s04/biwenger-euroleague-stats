# Spec Delta

## Purpose

Resolve duplicate observations before ranking sporting candidates. Preserve provenance and reject unproven precedence.

## ADDED Requirements

### Requirement: Deterministic game resolution

Duplicate fantasy game IDs can carry incompatible dates. The first date seen can decide which sporting game is selected. A fantasy game SHALL resolve to the same sporting identity or unresolved reason for every ordering of equivalent source batches. An ambiguous observation SHALL NOT replace a stored link.

#### Scenario: Conflicting dates

- **WHEN** the same fantasy game and teams appear with October 10 and 15 kickoffs and no documented precedence
- **THEN** neither candidate 21 nor 22 is published for that game in either order and unrelated games remain eligible.

#### Scenario: Equivalent aliases

- **WHEN** duplicate sources agree on the scoped identity, teams and date
- **THEN** one proposal is produced using mapped home and away teams, round preference and date proximity.

#### Scenario: Ambiguity

- **WHEN** two sporting candidates tie or missing dates prevent breaking a tie
- **THEN** the game remains unresolved with a reason and no arbitrary selection.

#### Scenario: Contradiction

- **WHEN** teams disagree for the same ID or distinct proposed links claim one sporting game
- **THEN** the contested links are not published and existing claims survive.
