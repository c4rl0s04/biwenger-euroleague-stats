---
title: Agent workflow
description: Reproducible setup, curated skills, architecture enforcement, and acceptance evidence.
audience:
  - contributor
  - maintainer
  - agent
status: active
---

# Agent workflow

[AGENTS.md](../../AGENTS.md) is the repository instruction entry point. Agent compatibility files
link to it. [Application layers](../architecture/application-layers.md) describes the current
request boundaries. Track open work in [GitHub Issues](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues).

## Planning a change

Start one session per change in the task worktree root. Use GitHub Issues for status and link the
issue from the proposal. Keep private league data and credentials out of examples.

- **S** — Record the goal and acceptance criteria in an issue, test the fix and open a PR.
  If expected behavior changes, pause and switch to M.
- **M** — Use OpenSpec for one independently reviewable outcome. Split unrelated goals into
  separate changes.
- **L** — Agree on users, constraints and exclusions in a brief. Record durable decisions as
  ADRs before planning individual M changes.

Install the CLI once per development environment with `npm install -g @fission-ai/openspec@2.3.0`
and disable telemetry with `openspec config set telemetry.enabled false`. Project skills are
versioned for Codex and Claude Code. Open a fresh session after checkout to discover them.

1. Use `openspec-explore` for unresolved questions. Identify who needs the change, how it works
   today, what should improve and how success will be measured.
2. Use `openspec-propose` to create `openspec/changes/<change>/`. Review the proposal and exclusions,
   delta specs with testable scenarios, design and ordered tasks with verification steps.
   Specify only the affected behavior. Check with `openspec validate <change> --strict`.
3. Wait for owner approval. If scope changes, use `openspec-update-change` and confirm the revised
   plan before proceeding. Use `openspec-apply-change` to implement approved tasks and record
   progress in `tasks.md`. Resume with `openspec status --change <change>`.
4. Check acceptance scenarios, run focused checks and `openspec validate --all`, then attach evidence
   to the draft PR. CI runs the full checks. The owner reviews and merges.
5. After integration, use `openspec-archive-change` in a follow-up worktree from updated main.
   Review the resulting changes to `openspec/specs/`, validate again and submit the archive for review.

## Worktree setup

Use Node **24.20.0**, pinned in [.nvmrc](../../.nvmrc) and [.node-version](../../.node-version).
CI reads the same pin. With nvm, run `nvm install && nvm use`; another version manager is fine.
Do not change the machine-wide runtime or production deployment configuration as a setup side effect.

After creating a sibling worktree under the naming rules in AGENTS.md:

```bash
npm run worktree:setup
npm run dev:worktree
```

Setup checks the exact runtime and runs `npm ci`, including the existing Husky preparation. It does
not copy environment files, start syncs, create databases, or load provider credentials. Existing
application environment configuration remains a separate, explicit local-development choice.

The development action selects a stable port based on the checkout path, probes availability, and
prints its URL. Set `PLAYWRIGHT_BASE_URL` to that URL for manual browser verification. It never
silently reuses another worktree's server.

[Codex local environment](../../.codex/environments/environment.toml) exposes setup, Run, Verify,
and Browser tests. Codex-created worktrees use its setup hook; manually created sibling worktrees
must run the setup command themselves. Select the pinned Node version before launching the app.

## Repository skills

| Skill                                                                        | Scope                                         |
| ---------------------------------------------------------------------------- | --------------------------------------------- |
| [feature-migration](../../.agents/skills/feature-migration/SKILL.md)         | Contract-preserving domain migration          |
| [project-ui](../../.agents/skills/project-ui/SKILL.md)                       | Existing product UI and responsive refinement |
| [next-best-practices](../../.agents/skills/next-best-practices/SKILL.md)     | Relevant App Router and RSC guidance          |
| [accessibility](../../.agents/skills/accessibility/SKILL.md)                 | Keyboard, focus, semantics and accessibility  |
| [tailwind-css-patterns](../../.agents/skills/tailwind-css-patterns/SKILL.md) | CSS utilities and responsive implementation   |
| [frontend-design](../../.agents/skills/frontend-design/SKILL.md)             | Deliberately requested new visual directions  |

Use the smallest relevant set. The repository skills are portable and require no optional global
plugin. Personal skills such as impeccable, API/interface design, and motion review can supplement
these when available and appropriate; they do not override scope or compatibility.

The overlapping branding, banner, slides, design-system, design, ui-styling, and ui-ux-pro-max bundles
were removed from repository discovery. They included unrelated marketing workflows, nonportable
Claude paths/tool names, or broken external symlinks. Their prior versions remain in Git history.
No user-wide skill or plugin is uninstalled. Install a specialized package only for a demonstrated
need, then verify its scripts, references, dependencies, and trigger descriptions.

`npm run skills:check` validates repository skill metadata, local Markdown references, and known
nonportable instruction patterns. It is a packaging check, not proof of the quality of skill advice.

## Architecture enforcement

`npm run architecture:check` parses source imports/re-exports with TypeScript resolution. It checks
cross-feature deep imports throughout source, feature dependency cycles including type edges,
client-safe runtime graphs, persistence ownership inside features, and migrated framework adapters.
It follows relative and alias imports, literal dynamic imports, and CommonJS requires.
The Hoopgrid domain CLI is also scanned and must use feature contracts instead of direct
persistence. Other operational infrastructure scripts remain inventoried separately. Import
checks cannot detect inline business rules; legacy presentation still requires semantic review.

[Policy](../../scripts/architecture/policy.json) lists the migrated pages/routes under enforcement.
Add entrypoints as each domain migrates. Legacy global modules are traversed when reached from
protected code; this is not a blanket migration of every old module. Nonliteral dynamic module
resolution in protected code fails and needs an exact reviewed exception because a static graph
cannot determine its target.

Existing debt uses exact edge exceptions with a reason and removal condition. Unused exceptions
fail, so resolved debt is removed. Matches now consumes the Rounds server contract.
The old Players-to-legacy-manager-service exception was removed when Managers took ownership.
The retained manager HTTP routes have exact exceptions for their unchanged authentication and
credential infrastructure edges, pending that separate security gate. These do not permit domain
queries outside feature ownership. Do not add broad directory exemptions to silence failures.

## Verification and handoff

Use [testing](testing.md) for commands and browser prerequisites. Run focused local checks for the
affected behavior; CI owns the full suite after the pull request is opened. `npm run verify` remains
available for an explicit request or a specific risk or failure, and runs the standard checks
sequentially with two Vitest workers, a database-disabled build, and offline schema checks.

Record actual command results, baseline warnings, browser routes/viewports, and skipped checks.
Do not run production mutations to satisfy local validation. Keep a concrete completion checklist
for sustained setup or migration work; completion requires evidence for each item.
