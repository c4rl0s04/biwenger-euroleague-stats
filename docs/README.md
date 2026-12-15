---
title: Documentation Home
description: Entry point for the Biwenger Stats project knowledge base.
audience:
  - newcomer
  - contributor
  - maintainer
  - operator
  - agent
status: active
---

# Biwenger Stats documentation

This folder is both the project knowledge base and a portable [Obsidian](https://obsidian.md/)
vault. It uses standard Markdown links so every note remains usable in GitHub and ordinary
editors without Obsidian plugins.

## Start here

| I want to…                                                         | Read                                                                              |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Understand where the data comes from and what the app does with it | [How it works](architecture/system-overview.md)                                   |
| Explore screens and feature behavior                               | [Product](product/README.md)                                                      |
| Install the app or run a synthetic development environment         | [Getting started](getting-started/README.md)                                      |
| Change the code                                                    | [Contributing](contributing/README.md) and [architecture](architecture/README.md) |
| Deploy, sync, or recover the app                                   | [Operations](operations/README.md)                                                |
| Check a route, command, or setting                                 | [Reference](reference/README.md)                                                  |

Coding agents start with [AGENTS.md](../AGENTS.md). Use [GitHub Issues](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues) for open work.

Resume technical consolidation from the [roadmap and PR review queue](consolidation-roadmap.md).

## Decisions and history

- [December PR review](audits/2026-12-pr-review.md) records evidence and recommendations for the consolidation queue.
- [December architecture audit](audits/2026-12-architecture.md) maps feature boundaries, sync risks, Biwenger operations and follow-up work.
- [Architecture decisions](decisions/README.md) explain choices that shape the system today.
- [Migration history](migration/README.md) preserves rollout plans, reviews, and acceptance evidence.
- [Sync and persistence audit](audits/sync-and-persistence-audit.md) records writer responsibilities and execution evidence.
- [L2 sync audit and requirements](audits/2026-12-l2-sync.md) records reproduced gaps, acceptance cases for all 15 steps and the proposed repair order.
- [December sync reliability review](audits/2026-12-sync-reliability.md) covers replay safety, recovery and operational blind spots.
- [Documentation assets](_assets/README.md) explains how to store and update visuals.

See the [style guide](contributing/documentation-style.md) for content ownership and Markdown conventions.
