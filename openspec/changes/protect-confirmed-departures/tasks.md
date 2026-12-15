# Tasks

> Deferred under ADR-0011. This is a future option, outside the M2 and M3 release gates. Revisit only with evidence of independently stale provider reads and renewed approval.

## 1. Evidence and approval

- [ ] 1.1 Reproduce stale reassignment after restart with a fresh CLI process, stubbed traffic and disposable PostgreSQL. Contrast a never-owned player and a confirmed departure. Verify whether the actual client exposes stable identity and comparable ordering evidence.
- [ ] 1.2 Document the exact ordering and resolution rule with a legitimate reacquisition example. If evidence is insufficient, stop before schema work and propose a reviewed resolution path.
- [ ] 1.3 Obtain separate approval for schema, scoped identity, access, migration order, retention, writer compatibility and rollback. Record the decision before implementation.

## 2. Durable publication

- [ ] 2.1 After approval, implement additive storage and rehearse migrations on disposable data. Verify denied public access, scoped uniqueness, isolation and no inferred backfill.
- [ ] 2.2 Commit the guarded clear and evidence together. Inject failures on both writes, race duplicate confirmations and prove replay cannot clear a later owner.
- [ ] 2.3 Enforce the guard on full import and replay. Test absence, contradictory assignments, missing storage, unrelated scopes, authorized reacquisition and an older reply after resolution across restarts.
- [ ] 2.4 Rehearse rollback without deleting evidence. Record pending reasons and conflict counts. Review evidence independently of the completed concurrency work.

## 3. Verification

- [ ] 3.1 Run focused tests with `RUN_SYNC_MODULE_DB_TESTS=true SKIP_DB=true npm run test:run -- src/lib/sync/modules/biwenger-squads src/lib/sync/modules/initial-squads src/lib/sync/__tests__/pipeline.integration.test.ts src/features/ownership src/features/market/commands src/app/api/market` and any new database gates. Run focused ESLint, `npm run typecheck`, `npm run architecture:check`, `npm run db:audit:schema:metadata`, `npx --no-install drizzle-kit check`, `npm run docs:check`, `openspec validate --all --strict` and `git diff --check`. Record results, skipped checks and remaining rollout gates.
