# daily-market-snapshots Specification

## Purpose

Preserve the saved market day when incoming sales disagree.

## Requirements

### Requirement: Daily market snapshots

The last listing for a player wins even when reversing input changes the seller or price. The sync process SHALL validate daily listing identity before replacing the saved day.

#### Scenario: Equivalent sales

- **WHEN** two normalized sales agree on player, seller and amount
- **THEN** one listing is retained and a repeated snapshot produces no further writes

#### Scenario: Conflicting sales

- **WHEN** rows for one daily key disagree on seller or price in either order
- **THEN** the module reports a safe conflict reason and leaves the entire saved day intact

#### Scenario: Valid replacement

- **WHEN** an unambiguous snapshot changes one day
- **THEN** only the intended day and league scope can change
