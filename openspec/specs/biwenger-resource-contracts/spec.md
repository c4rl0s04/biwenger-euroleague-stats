# Biwenger resource contracts

## Purpose

Expose typed account, offer and squad operations through the server-only provider feature. Require verified account and league scope, classify command evidence and bound the seller request.

## Requirements

### Requirement: Scoped access

The private offer service parses account replies locally while the squad importer consumes raw responses. The client can turn an empty HTTP success into a synthetic acknowledgment. The provider boundary SHALL verify private actor and league scope before dispatch and preserve distinct scheduled access.

#### Scenario: Mismatched binding

- **WHEN** the account, membership, source league or writable season is missing, duplicated or inconsistent
- **THEN** the pilot sends zero commands and never uses scheduled credentials.

#### Scenario: Interleaved accounts

- **WHEN** two managers and a scheduled import use the same client concurrently
- **THEN** each request retains its own verified scope and private replies are never publicly cached.

### Requirement: Typed reads

The provider SHALL validate each endpoint response before returning typed data.

#### Scenario: Equivalent identities

- **WHEN** valid private and scheduled responses represent the same player
- **THEN** both yield the same player identity without exposing another account's offers.

#### Scenario: Invalid coverage

- **WHEN** a squad response lacks the required players collection or contains an invalid player ID
- **THEN** the reader reports invalid evidence instead of returning an empty squad.

### Requirement: Command evidence

An eligible seller attempt SHALL dispatch at most once and distinguish acknowledgment, rejection and unknown delivery.

#### Scenario: Positive evidence

- **WHEN** the endpoint returns a documented affirmative reply without negative evidence
- **THEN** the caller receives acknowledgment without a claim of departure.

#### Scenario: Negative evidence

- **WHEN** HTTP success contains an explicit provider rejection
- **THEN** the caller receives rejection.

#### Scenario: Uncertain result

- **WHEN** the command times out after dispatch or returns an unsupported empty or malformed reply
- **THEN** the outcome is unknown with no automatic resend or raw body exposure.

#### Scenario: Expired preflight

- **WHEN** the deadline expires before dispatch
- **THEN** no command is sent.
