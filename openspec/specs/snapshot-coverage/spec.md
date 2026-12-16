# snapshot-coverage Specification

## Purpose

Classify coverage for the requested league, season, manager and market day before interpreting absence.

## Requirements

### Requirement: Authority for destructive replacement

The system SHALL validate scope and response integrity before comparing rows. It SHALL NOT publish a replacement from partial, restricted, mismatched or unfinished observations. Authoritative coverage requires a documented complete source or verified terminal traversal for the exact scope.

#### Scenario: Consistent but unfinished page

- **WHEN** a provider returns the same valid page twice with an outstanding cursor
- **THEN** neither repetition nor a matching row count authorizes replacement.

### Requirement: Active member identity

The system SHALL require the requested league ID, the configured actor and identical nonempty sets of unique valid IDs in `users` and `standings`. It SHALL allow initial load, updates and additions when no active member is omitted. Each deactivation SHALL require independent explicit confirmation for that member or complete authoritative coverage of the scoped active list.

#### Scenario: First load and subsequent addition

- **WHEN** both collections contain the same managers in different orders, include the actor and retain every saved active member
- **THEN** the system can load an empty baseline or add a new or returning manager without requiring proof of departures.

#### Scenario: Equal counts conceal different identities

- **WHEN** the lists differ by one ID, contain duplicates, omit the actor or identify another league
- **THEN** no membership changes are published and dependent coverage is withheld.

#### Scenario: Partial membership

- **WHEN** both lists omit a saved active manager and add a new one without proof of departure
- **THEN** the membership snapshot is retained, the step reports blocked and dependent ownership and opening roster coverage are withheld.

#### Scenario: Verified departure

- **WHEN** a complete scoped league observation or independent explicit evidence confirms the only missing manager has left
- **THEN** only the intended membership is deactivated and a fresh squad comparison uses the verified scope.

### Requirement: Independent roster coverage

The system SHALL require accepted membership matching the stored active set and fresh membership reads for isolated repair. Every roster SHALL echo its manager ID and contain as many distinct valid players as that manager's nonnegative integer `teamSize`. No player SHALL have multiple owners. A final league read SHALL confirm unchanged scope, members and individual sizes before guarded publication.

#### Scenario: Ordinary ownership change

- **WHEN** all checks pass, the original local baseline remains current and the incoming nonempty rosters change ownership
- **THEN** ownership is published together and a stable replay certifies coverage with no further writes.

#### Scenario: Manager sizes drift but the total stays constant

- **WHEN** one manager gains a player and another loses one between the two league reads
- **THEN** no ownership changes or new opening coverage are committed even if the league total matches.

#### Scenario: Stored membership alone

- **WHEN** isolated repair finds a stored active manager but fresh participant evidence is unavailable or differs
- **THEN** ownership is retained and no complete coverage is reported.

#### Scenario: One manager has incomplete coverage

- **WHEN** membership is verified but one roster is partial, restricted, attributed to another manager, inconsistent with its size, missing a size, in conflict with another owner or emptying a saved roster without confirmation
- **THEN** the complete ownership projection is retained and no new opening roster coverage is certified.

### Requirement: Empty roster protection

An empty roster SHALL require size zero. Clearing prior assignments from an empty list SHALL additionally require independent explicit confirmation or authoritative full coverage for that manager.

#### Scenario: Empty roster without prior assignments

- **WHEN** the roster is empty, the verified size is zero, no saved assignments are affected and all other checks pass
- **THEN** the roster can participate in routine publication without additional confirmation.

#### Scenario: Confirmed empty roster

- **WHEN** every expected manager is verified and one roster is confirmed empty for that manager and scope
- **THEN** the guarded comparison can remove that manager's former assignments while preserving other verified assignments.

### Requirement: Market visibility and cycle

A compatible scheduled observation SHALL permit additions and updates when all saved daily player keys remain present. An omission SHALL block the entire daily proposal unless authoritative coverage includes all sellers and free players in the scoped cycle. Private evidence SHALL be limited to the actor's listings. The local 05:00 Madrid boundary SHALL NOT certify a provider cycle.

#### Scenario: Compatible sales without omissions

- **WHEN** the scoped scheduled observation retains every saved player key and adds a listing or updates an unambiguous price
- **THEN** changes can be applied to that day without claiming completeness for unseen listings.

#### Scenario: Mixed changes with an unexplained removal

- **WHEN** a scheduled read changes a price and omits a free listing while every own listing matches the private view
- **THEN** the saved price and omitted listing are both retained and the step reports blocked.

#### Scenario: Partial market

- **WHEN** a private listing, partial page or unknown coverage would remove a listing
- **THEN** the saved day remains intact and no replacement is reported.

#### Scenario: Verified empty day

- **WHEN** the authoritative scheduled source confirms complete empty sales for a single league and market day
- **THEN** only that day is cleared and replay commits no changes.

#### Scenario: Boundary crossing

- **WHEN** retrieval spans 05:00 Madrid and the response cannot be attributed to one trading day
- **THEN** neither day is replaced.

#### Scenario: A view omits the actor's listings

- **WHEN** a private or filtered view excludes the actor's own listings or the observation contains conflicting cycle evidence
- **THEN** the saved day remains intact even if the request started and ended on the same local market day.

### Requirement: Operational acceptance

The production readers SHALL support routine publication before rollout. Verification SHALL exercise the actual coverage decision without injecting a positive verdict.

#### Scenario: Ordinary sync and replay

- **WHEN** the CLI receives representative complete standings, rosters and sales through the production adapters using synthetic transport fixtures based on the approved operational rules
- **THEN** ordinary changes reach the saved projections, identical replay makes no changes and the test checks individual outcomes and stored values independently of the overall exit code.
