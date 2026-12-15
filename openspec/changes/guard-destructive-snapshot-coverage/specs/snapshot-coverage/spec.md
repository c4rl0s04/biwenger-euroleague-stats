# Spec Delta

## Purpose

Classify coverage for the requested league, season and market day before interpreting absence.

## ADDED Requirements

### Requirement: Authority for destructive replacement

A syntactically valid subset can remove league members or listings and shrink the baseline used for squad replacement. Absence SHALL justify destructive replacement only for a complete authoritative observation of the exact scope. A failed membership decision SHALL NOT certify downstream ownership coverage.

#### Scenario: Partial membership

- **WHEN** a subset omits an active manager and completeness cannot be established
- **THEN** the membership snapshot is retained, the step reports blocked and dependent ownership and opening roster coverage are withheld.

#### Scenario: Partial market

- **WHEN** a private listing, partial page or unknown coverage would remove a listing
- **THEN** the saved day remains intact and no replacement is reported.

#### Scenario: Verified empty day

- **WHEN** the authoritative scheduled source confirms complete empty sales for a single league and market day
- **THEN** only that day is cleared and replay commits no changes.

#### Scenario: Verified departure

- **WHEN** a complete league snapshot confirms a manager has left
- **THEN** only the intended membership is deactivated and a fresh squad comparison uses the verified scope.

#### Scenario: Boundary crossing

- **WHEN** retrieval spans 05:00 Madrid and the response cannot be attributed to one trading day
- **THEN** neither day is replaced.

### Requirement: Independent roster coverage

The current reader associates a player list with the requested manager and accepts empty lists. Full ownership publication SHALL require verified active membership and independently verified roster coverage for every expected manager in that league and season.

#### Scenario: One manager has incomplete coverage

- **WHEN** membership is verified but one roster is partial, restricted, attributed to another manager or empty without authoritative evidence
- **THEN** the complete ownership projection is retained and no new opening roster coverage is certified.

#### Scenario: Confirmed empty roster

- **WHEN** every expected manager is verified and one roster is confirmed empty for that manager and scope
- **THEN** the guarded comparison can remove that manager's former assignments while preserving other verified assignments.

### Requirement: Market visibility and cycle

Market replacement SHALL require evidence covering all relevant sellers in the target league and trading cycle.

#### Scenario: A view omits the actor's listings

- **WHEN** a private or filtered view excludes the actor's own listings or the local day cannot be tied to the provider cycle
- **THEN** the saved day remains intact even if the request started and ended on the same local market day.

### Requirement: Operational acceptance

The production readers SHALL support routine publication before rollout. Verification SHALL exercise the actual coverage decision without injecting a positive verdict.

#### Scenario: Ordinary sync and replay

- **WHEN** the CLI receives representative complete standings, rosters and sales through the production adapters using synthetic transport fixtures based on established contracts
- **THEN** ordinary changes reach the saved projections, identical replay makes no changes and the test checks individual outcomes and stored values independently of the overall exit code.
