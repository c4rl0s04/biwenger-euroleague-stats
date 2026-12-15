# Design

## Context

F4 · R5, R11, R12 in the [sync audit](https://github.com/c4rl0s04/biwenger-euroleague-stats/pull/311). Independent. The manager currently checks only a selected repair for incomplete status. The shared job invokes the CLI through npm.

## Goals / Non-Goals

Finish independent work and expose incomplete runs through the manager, CLI and GitHub Actions. Exclude schedule changes, automatic retries, external notifications and treating every pending feed as failure.

## Decisions

1. Evaluate required steps selected for the mode after all independent work finishes. Keep unavailable dependencies blocked transitively. Preserve the existing lock path and failures. Otherwise a blocked or conflicting required step makes the run incomplete. Pending data alone remains a visible nonfatal outcome.
2. Emit safe scope, blocker and committed counts without a success banner. Preserve code 2 through the CLI and npm. In the shared workflow capture the command result, annotate incomplete runs and exit with the original code. Do not swallow preflight or hard failures. No external notifications.

## Risks / Trade-offs

More visible failures may prompt unnecessary reruns. To mitigate this, document operator triage and verify no automatic replay. Retain lock 75 and hard failure 1.

## Migration Plan

Release reporter, CLI and job together. Revert them together if incompatible and disclose partial status in the runbook. No schema changes, production operations or real provider commands are required.
