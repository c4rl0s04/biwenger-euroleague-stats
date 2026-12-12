# Repository working conventions

## Task routing and source of truth

These rules are the repository instruction entry point. Keep detailed guidance in the
[knowledge base](docs/README.md); compatibility agent files link here instead of duplicating rules.

- Architecture or API work: read [application layers](docs/architecture/application-layers.md)
  and the relevant [architecture guide](docs/architecture/README.md). Use the repository
  [feature-migration skill](.agents/skills/feature-migration/SKILL.md) for a migration.
- UI changes: read [design context](docs/product/design-system.md) and use
  [project-ui](.agents/skills/project-ui/SKILL.md). Use a redesign skill only for intended design work.
- Setup, skills, and verification: read [agent workflow](docs/contributing/agent-workflow.md) and
  [testing](docs/contributing/testing.md).
- Database or sync work: read [database safety](docs/operations/database-safety.md) and
  [data and sync](docs/architecture/data-and-sync.md).

Use [GitHub Issues](https://github.com/c4rl0s04/biwenger-euroleague-stats/issues) for open work.
Historical plans and acceptance evidence are indexed in [migration history](docs/migration/README.md).

The current task and approved scope take precedence over skill suggestions. Skills do not authorize
redesigns, dependency changes, provider operations, or API changes outside that scope.
Legacy global directories remain supported during migration; they are not templates for new features.
TypeScript/TSX is preferred at new feature boundaries; retain untouched JavaScript without bulk conversion.

## Planning and commands

Use the [change workflow](docs/contributing/agent-workflow.md#planning-a-change) for each task.
Keep small fixes (S) in GitHub Issues. For features and behavior changes (M), propose an OpenSpec
change and wait for owner approval before implementation. For architecture, data model or security
changes (L), agree on scope and record decisions before splitting work into M changes.

Use Node 24.20.0 with `npm run worktree:setup` and `npm run dev:worktree`. Run
`openspec validate --all` for specs, `npm run skills:check` for skills, `npm run docs:check` for
docs and `npm run test:run -- <path>` for focused tests. Follow the validation expectations below.
Track required owner actions for external state (Vercel, Supabase, scheduled syncs) in the plan.

## Git branches and worktrees

- Develop every new feature, fix, refactor, or other non-trivial change in a dedicated Git worktree.
- Do not implement new work directly in the primary repository checkout when an isolated worktree can be used.
- Before creating a worktree, inspect the current branch, working tree, and existing worktrees. Preserve all unrelated or uncommitted user changes.
- Create worktrees as siblings of the primary checkout, using the pattern `../biwengerstats-next-<short-task-name>`.
- Create branches with a descriptive conventional prefix:
  - `feature/<short-task-name>` for product features.
  - `fix/<short-task-name>` for bug fixes.
  - `refactor/<short-task-name>` for structural changes without intended behavior changes.
  - `chore/<short-task-name>` for maintenance and tooling.
  - `docs/<short-task-name>` for documentation-only work.
- Do not create branches whose names begin with `codex/`.
- Never reuse a worktree that contains unrelated uncommitted changes.
- If the requested branch already exists or is checked out in another worktree, use that worktree when it belongs to the same task; otherwise stop and report the conflict before making changes.
- Keep commits modular and scoped to the task. Do not stage, commit, discard, or rewrite unrelated user changes.
- Run relevant validation in the task worktree before committing or pushing.
- Only remove a task worktree or delete a branch after confirming its work has been integrated or the user explicitly requests removal.

## Starting new work

For a new implementation task, use this sequence unless the user explicitly requests a different workflow:

1. Inspect `git status`, the current branch, and `git worktree list`.
2. Choose a short descriptive task name and the appropriate branch prefix.
3. Create a sibling worktree from the intended base branch.
4. Perform all edits, tests, commits, and pushes from that worktree.
5. Report the branch and worktree path so the user can run and review the implementation locally.

Small read-only investigations and explanations do not require a new worktree. A trivial documentation or configuration edit may remain in the current worktree only when it is clean and the user has not requested isolation.

## Architecture boundaries

- Organize business-domain code under `src/features/<feature>` when a feature boundary exists or is being introduced.
- Use `public.ts` for client-safe components, view models, and types. Use `server.ts`, beginning with `import 'server-only'`, for services, queries, repositories, and other server-only exports.
- Do not deep-import another feature's internal queries, mappers, services, or components. Consume its deliberate `public.ts` or `server.ts` contract, or introduce a clearly owned shared abstraction only when reuse is demonstrated.
- Keep `src/components/ui` limited to domain-agnostic visual primitives. Feature-specific cards, charts, tables, screens, and interaction components belong to their owning feature.
- Avoid speculative global abstractions. Similar appearance alone is not sufficient reason to merge components with different domain behavior.
- Pages and layouts should remain thin framework adapters: parse framework inputs, invoke feature services, and compose feature screens.
- Prefer this read flow: `Page or Route Handler -> feature service -> query or repository -> mapper -> serializable view model -> screen or component`.
- Server Components should call server services directly. Do not add or call internal REST endpoints solely to move data between code running in the same application.
- Route Handlers that expose an existing HTTP contract must reuse the same feature services as Server Components rather than duplicate queries or business logic.
- Database and Drizzle access belongs in a feature query or repository layer, or in clearly owned database infrastructure. Do not access the database directly from pages, presentation components, or Route Handlers.
- Presentation components must not receive raw Drizzle records, provider responses, or database-shaped objects. Map them to explicit, typed, plain, serializable view models first.
- Keep Client Components focused on browser interaction and local UI state. Data passed from Server Components to Client Components must be serializable.
- Desktop and mobile may use different compositions, but they should consume the same domain view models and preserve information parity unless a product requirement explicitly says otherwise.

## Contracts, validation, and caching

- Define typed input and output contracts at feature boundaries. Avoid `any`, `Record<string, any>`, and implicit database result types at public boundaries.
- Validate untrusted input at system edges, including route parameters, query strings, request bodies, environment variables, and third-party provider responses. Do not scatter redundant validation between trusted internal functions.
- Treat existing URLs, navigation, query parameters, response envelopes, status codes, ordering, and observable error behavior as compatibility contracts during refactors.
- Prefer additive, backward-compatible contract changes. Do not silently remove fields or change their meaning or type.
- Each feature service must make its access policy and freshness policy explicit. Preserve existing cache behavior during structural migrations unless a cache change is specifically authorized.
- Never apply public caching to authenticated, user-specific, credential-related, or mutation responses. Such responses must use an appropriate private or no-store policy.
- Do not assume application proxy or page protection also protects `/api` routes. Every Route Handler must deliberately enforce or document its own authentication and authorization policy.
- Preserve and explicitly handle loading, empty, not-found, validation-error, and unexpected-error states. Use the appropriate Next.js route boundaries where applicable.

## Security and external systems

- Never expose credentials, provider tokens, encryption material, or sensitive session data through responses, serialized props, client components, logs, errors, fixtures, or snapshots.
- Do not log secrets or complete third-party payloads. Log only the minimum identifiers and metadata needed for diagnosis.
- Architectural read-flow refactors do not authorize changes to authentication, sessions, credential encryption, keyrings, credential storage or rotation behavior, provider mutations, or authorization policy.
- Do not perform real provider mutations, production database operations, secret rotation, deployment configuration changes, or environment-variable changes unless the user explicitly authorizes them.
- Do not modify database schemas or create or apply migrations unless schema work is explicitly in scope. When authorized, keep schema changes and data migrations reviewable and independently verifiable.

## Refactor compatibility and scope

- Architectural refactors must preserve current URLs, navigation, authentication and authorization behavior, HTTP contracts, cache semantics, visual appearance, interactions, and desktop/mobile information parity unless the task explicitly changes them.
- A refactor does not authorize a visual redesign, dependency upgrade, framework migration, unrelated cleanup, deployment, or changes to another feature.
- Do not mix read-model restructuring with security-sensitive mutations unless the task explicitly covers both.
- Remove obsolete files and duplicate implementations only after verifying that they have no remaining consumers.
- Keep temporary compatibility adapters only when necessary to preserve a current contract, document why they exist, and avoid creating parallel permanent implementations.

## Validation expectations

- Establish a focused baseline before a non-trivial refactor so pre-existing failures are distinguishable from regressions.
- Add and run focused tests for changed behavior, including feature boundaries, validation, mappers, services, access and cache policy, and preserved HTTP contracts where applicable. Run fast static checks relevant to the touched files and `git diff --check` before handoff.
- For architecture migrations, run `npm run architecture:check` and verify that pages and presentation components do not import database/query internals and that client-safe entrypoints do not export server-only code.
- Run schema or migration consistency checks when the affected code reads database-backed models, even when no schema change is intended.
- Run focused browser checks for changed UI behavior when practical; identify any unverified visual behavior. The full browser suite runs in CI.
- Do not run `npm run verify`, the full unit suite, full lint, or a production build locally by default. GitHub Actions owns the full validation after a pull request is opened. Run broader local checks only when a specific risk or failure requires them, or the user asks.
- For implementation intended for remote review, push the task branch and open a draft pull request unless the user requests local-only work or remote access is unavailable. Hand off with CI pending. Do not wait for or poll CI checks. Return to a CI failure when the user asks for investigation or repair. CI must pass before merge.
- Report every local validation command and its result, remaining risks, the pull request and pending CI status when applicable, and whether the task worktree is clean. If a required focused check failed or was skipped, state the exact limitation; do not claim that the change is fully verified while CI is pending.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
