# Proposal

## Why

Existing board transfers bypass insertion, so bids supplied later may remain missing. Track this stage 2 change in [#277](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues/277).

## What Changes

Reconcile verified late bids for an existing transfer while preserving known history.

Out of scope — reissuing transfers, submitting bids, destructive replacement and schema changes.

## Capabilities

### New Capabilities

- `transfer-bid-reconciliation` — Reconcile verified late bids for an existing transfer while preserving known history.

### Modified Capabilities

None.

## Impact

Review biwenger-board/index.ts and db/mutations/board-transfer.ts. Use synthetic provider inputs and disposable local storage. No schema, schedule or production operations are required.
