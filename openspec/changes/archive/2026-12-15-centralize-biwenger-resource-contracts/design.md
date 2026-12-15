# Design

## Context

Personal helpers currently supply a token and user ID. The transport can infer the league from configuration. The scheduled endpoint returns a different shape from the private account endpoint.

## Goals / Non-Goals

Expose typed account, offer and squad operations through the server-only provider feature. Require verified account and league scope, classify command evidence and bound the seller request.

Excluded work — changing persistence, ownership ordering, public HTTP envelopes, credential storage, unrelated commands or packaging a standalone SDK.

## Decisions

1. Resolve the writable season and source league in the application service. Reuse verifyBiwengerManager to check exactly one matching account membership. Pass a complete explicit context through private calls. Never substitute a sync identity. Recheck the live account ID against that identity. Keep the provider independent of sessions and SQL.
2. Own endpoint paths and schemas under src/features/provider/server, exported through server.ts. Preserve distinct account and league envelopes, share validated player identities, and leave eligibility and cross-roster checks to consumers. Migrate the pilot and scheduled squad adapter only.
3. Capture transport evidence before fallback wrappers are created. Parse acknowledgment using the offer endpoint contract. Explicit negative evidence wins over HTTP success. Treat unsupported empty replies, malformed responses and lost replies as unknown. Use one end-to-end deadline with time reserved for follow-up reads. Bound each call by remaining time, cap read retries and send no command after expiry. Never retry a dispatched command.

## Risks / Trade-offs

One extra identity read adds latency. Measure the existing route budget with a fake clock and document the limit before enabling the pilot. Keep private reads uncached and diagnostics free of credentials and bodies. Roll back adapters together without changing retry policy.

## Migration Plan

First reproduce the current behavior against stubbed provider traffic and disposable local data. Verify the scenarios below the affected application boundary and through the real consumer. Keep existing external contracts. Do not change production settings, schedules, credentials or schema.
