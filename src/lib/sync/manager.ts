import { randomUUID } from 'node:crypto';
import { withBiwengerRunLeague } from '../api/biwenger-league-context';
import type { Pool, PoolClient } from 'pg';
import { createEuroleagueClient } from '../api/euroleague/runtime';
import { pool } from '../db/client';
import { validateSchemaReady } from '../db/schema-validation';
import { clearCache } from '../utils/cache';
import { acquireAdvisoryLock, type AdvisoryLock } from './advisory-lock';
import {
  parseBiwengerCompetition,
  type BiwengerCompetitionSnapshot,
  type SyncExecutionContext,
} from './context';
import { canonicalRoundIds, resolveRoundId, type BiwengerRound } from './rounds';
import { assertSyncSeasonWritable } from './season-guard';
import { missingPersistedInput, type PersistedRequirement } from './repositories/requirements';
import { SyncReporter, type ReporterWriter } from './reporter';
import { captureSyncError } from '../observability/sync-sentry';

export type SyncMode = 'routine' | 'bootstrap' | 'live';
export type SyncSource = 'biwenger' | 'euroleague' | 'database' | 'biwenger+database';
export type SyncStatus =
  'updated' | 'unchanged' | 'pending' | 'no_work' | 'blocked' | 'conflict' | 'failed';
export type SyncPhase = 'retrieve' | 'prepare' | 'compare' | 'apply';

export interface SyncRuntime {
  db: Pool;
  euroleague: SyncExecutionContext['euroleague'];
}

export interface SyncRunResult {
  runId: string;
  mode: SyncMode;
  seasonId?: string;
  status: 'completed' | 'incomplete' | 'failed' | 'lock_unavailable';
  steps: {
    stepId: string;
    status: SyncStatus | 'completed';
    durationMs: number;
    reason?: string;
    counts?: Record<string, number>;
    proposed?: Record<string, number>;
    committed?: Record<string, number>;
    committedUnits?: { kind: string; id: string | number; count: number }[];
    phases: {
      phase: SyncPhase;
      unitId?: string | number;
      status: 'completed' | 'failed';
      durationMs: number;
    }[];
  }[];
}

export interface SyncStepResult {
  summary: string;
  counts?: Record<string, number>;
  warnings?: string[];
  status?: SyncStatus;
  reason?: string;
}

export interface SyncStepDefinition {
  id: string;
  title: string;
  source: SyncSource;
  writes: readonly string[];
  modes: readonly SyncMode[];
  dependencies: readonly string[];
  persistedRequirements?: Readonly<
    Record<string, PersistedRequirement | 'provider_fallback' | 'module_validates' | 'optional'>
  >;
  run: (manager: SyncManager) => Promise<SyncStepResult | void>;
}

export class SyncManager {
  readonly steps: SyncStepDefinition[] = [];
  readonly context: SyncExecutionContext;
  readonly logs: { type: string; message: string; timestamp: Date; error?: unknown }[] = [];
  readonly mode: SyncMode;
  readonly useAdvisoryLock: boolean;
  readonly lockKey: number;
  readonly forceGame?: number;
  readonly forceRound?: number;
  readonly previewPlayerMappings: boolean;
  readonly targetSeasonId?: string;
  readonly reporter: SyncReporter;
  hasErrors = false;
  lockUnavailable = false;
  warningsCount = 0;
  private currentStepWarnings: string[] = [];
  private roundIds = new Map<string, number>();
  private readonly runtime?: SyncRuntime;
  private currentStepId?: string;
  private readonly runId = randomUUID();
  private proposed: Record<string, number> = {};
  private committed: Record<string, number> = {};
  private committedUnits: NonNullable<SyncRunResult['steps'][number]['committedUnits']> = [];
  private failures = new Map<unknown, { phase: SyncPhase; unitId?: string | number }>();
  private phases: SyncRunResult['steps'][number]['phases'] = [];

  private readonly selectedStep?: string;

  constructor(
    options: {
      mode?: SyncMode;
      step?: string;
      useAdvisoryLock?: boolean;
      lockKey?: number;
      forceGame?: number;
      forceRound?: number;
      previewPlayerMappings?: boolean;
      seasonId?: string;
      reporter?: SyncReporter;
      writer?: ReporterWriter;
      runtime?: SyncRuntime;
    } = {}
  ) {
    this.selectedStep = options.step;
    this.mode = options.mode ?? 'routine';
    this.useAdvisoryLock = options.useAdvisoryLock ?? true;
    this.lockKey = options.lockKey ?? 823744;
    this.forceGame = options.forceGame;
    this.forceRound = options.forceRound;
    this.previewPlayerMappings = options.previewPlayerMappings ?? false;
    this.targetSeasonId = options.seasonId;
    this.runtime = options.runtime;
    this.context = {
      db: null,
      euroleague: options.runtime?.euroleague ?? createEuroleagueClient(),
    };
    this.reporter = options.reporter ?? new SyncReporter({ writer: options.writer });
  }

  addStep(step: SyncStepDefinition): void {
    this.steps.push(step);
  }

  setBiwengerCompetition(raw: unknown): BiwengerCompetitionSnapshot {
    return this.useBiwengerCompetition(parseBiwengerCompetition(raw));
  }

  useBiwengerCompetition(snapshot: BiwengerCompetitionSnapshot): BiwengerCompetitionSnapshot {
    this.context.biwenger = snapshot;
    this.roundIds = canonicalRoundIds(snapshot.rounds);
    return snapshot;
  }

  async getBiwengerCompetition(): Promise<BiwengerCompetitionSnapshot> {
    if (this.context.biwenger) return this.context.biwenger;
    const { fetchCompetition } = await import('../api/biwenger-client');
    return this.setBiwengerCompetition(await fetchCompetition());
  }

  resolveRoundId(round: Pick<BiwengerRound, 'id' | 'name'>): number {
    return resolveRoundId(round, this.roundIds);
  }

  private recordInfo(message: string): void {
    this.logs.push({ type: 'info', message, timestamp: new Date() });
  }

  log(message: string): void {
    this.recordInfo(message);
    this.reporter.stepDetail(message);
  }

  warn(message: string): void {
    this.logs.push({ type: 'warning', message, timestamp: new Date() });
    this.currentStepWarnings.push(message);
    this.warningsCount++;
    this.reporter.stepWarning(message);
  }

  error(
    message: string,
    error?: unknown,
    context?: { stepId?: string; durationMs?: number }
  ): void {
    this.logs.push({ type: 'error', message, error, timestamp: new Date() });
    this.hasErrors = true;
    captureSyncError(error || message, {
      stepId: context?.stepId,
      durationMs: context?.durationMs,
      seasonId: this.context.seasonId,
      syncMode: this.mode,
      warningsCount: this.warningsCount,
      extra: { message },
    });
  }

  countProposed(unit: string, amount: number): void {
    this.proposed[unit] = (this.proposed[unit] ?? 0) + amount;
  }

  countCommitted(unit: string, amount = 1, unitId?: string | number): void {
    this.committed[unit] = (this.committed[unit] ?? 0) + amount;
    if (unitId !== undefined) this.committedUnits.push({ kind: unit, id: unitId, count: amount });
  }

  async phase<T>(
    phase: SyncPhase,
    execute: () => T | Promise<T>,
    unitId?: string | number
  ): Promise<T> {
    const started = Date.now();
    let status: 'completed' | 'failed' = 'failed';
    try {
      const result = await execute();
      status = 'completed';
      return result;
    } catch (error) {
      this.failures.set(error, { phase, unitId });
      throw error;
    } finally {
      const record = { phase, status, unitId, durationMs: Date.now() - started };
      this.phases.push(record);
      this.log(
        `Sync phase: ${JSON.stringify({ runId: this.runId, seasonId: this.context.seasonId, mode: this.mode, stepId: this.currentStepId, ...record })}`
      );
    }
  }

  private getFailurePhase(error: unknown) {
    // Module errors may wrap the original provider or SQL exception.
    let cause = error;
    while (cause instanceof Error && !this.failures.has(cause) && cause.cause !== cause) {
      cause = cause.cause;
    }
    return this.failures.get(cause);
  }

  private reportOutcome(
    status: SyncStatus | 'completed' | 'lock_unavailable',
    durationMs: number,
    result?: {
      reason?: string;
      counts?: Record<string, number>;
      phase?: SyncPhase;
      unitId?: string | number;
    }
  ) {
    this.log(
      `Sync outcome: ${JSON.stringify({
        runId: this.runId,
        seasonId: this.context.seasonId ?? this.targetSeasonId,
        mode: this.mode,
        stepId: this.currentStepId,
        durationMs,
        status,
        ...result,
        proposed: this.proposed,
        committed: this.committed,
        committedUnits: this.committedUnits,
      })}`
    );
  }

  private reportStepCompletion(
    step: SyncStepDefinition,
    durationMs: number,
    result: SyncStepResult | void
  ): void {
    this.reportOutcome(result?.status ?? 'completed', durationMs, {
      reason: result?.reason,
      counts: result?.counts,
    });
    if (result?.summary) {
      this.recordInfo(result.summary);
    }
    if (result?.counts) {
      this.recordInfo(`Counts: ${JSON.stringify(result.counts)}`);
    }

    const unrenderedWarnings: string[] = [];
    const remainingEmitted = [...this.currentStepWarnings];

    for (const warning of result?.warnings || []) {
      const matchIdx = remainingEmitted.indexOf(warning);
      if (matchIdx !== -1) {
        remainingEmitted.splice(matchIdx, 1);
      } else {
        unrenderedWarnings.push(warning);
        this.warningsCount++;
        this.recordInfo(`Warning: ${warning}`);
      }
    }

    const stepResultForReporter = result ? { ...result, warnings: unrenderedWarnings } : result;
    this.reporter.stepCompleted({ step, durationMs, result: stepResultForReporter });
    if (result?.status === 'blocked' || result?.status === 'conflict') return;
    this.recordInfo(`${step.id} completed in ${durationMs}ms.`);
  }

  async run(): Promise<SyncRunResult> {
    const startedAt = Date.now();
    this.reporter.runStarted({ mode: this.mode, totalSteps: this.steps.length });
    this.recordInfo(`Starting ${this.mode} data sync...`);
    let advisoryLock: AdvisoryLock | null = null;
    const database = this.runtime?.db ?? pool;
    this.context.db = database;
    const selected = new Set(this.steps.map(({ id }) => id));
    const results: SyncRunResult['steps'] = [];
    let previewClient: PoolClient | undefined;
    const result = (status: SyncRunResult['status']): SyncRunResult => ({
      runId: this.runId,
      mode: this.mode,
      seasonId: this.context.seasonId,
      status,
      steps: results,
    });

    let incomplete = false;
    let completedStepsCount = 0;
    const failedSteps: string[] = [];
    const unavailableSteps = new Set<string>();
    this.warningsCount = 0;
    this.currentStepWarnings = [];

    try {
      if (this.useAdvisoryLock) {
        advisoryLock = await acquireAdvisoryLock(database, this.lockKey, this.mode);
        if (!advisoryLock.acquired) {
          this.lockUnavailable = true;
          this.reporter.runSkipped({ reason: 'Another synchronization is already running' });
          this.recordInfo('Another synchronization is already running. Skipping this run.');
          this.reportOutcome('lock_unavailable', Date.now() - startedAt, {
            reason: 'Synchronization lock is held',
          });
          return result('lock_unavailable');
        }
      }

      if (this.previewPlayerMappings) {
        previewClient = await (database as Pool).connect();
        await previewClient.query('BEGIN READ ONLY');
        this.context.db = previewClient;
      }
      await validateSchemaReady(this.context.db);

      const season = await assertSyncSeasonWritable(this.context.db, {
        explicitSeasonId: this.targetSeasonId,
        requireDatabase: !this.runtime,
        requireBiwenger:
          !this.previewPlayerMappings &&
          (!this.runtime || this.steps.some((step) => step.source.startsWith('biwenger'))),
      });
      this.context.season = season;
      this.context.seasonId = season.seasonId;

      const { CONFIG } = await import('../config');
      const leagueId = CONFIG.API.LEAGUE_ID || season.sourceLeagueId;

      this.reporter.seasonResolved({
        seasonId: season.seasonId,
        status: season.status,
        euroleagueCode: season.euroleagueCode,
      });
      this.recordInfo(
        `Writable season: ${season.seasonId} (${season.status}) [euroleague: ${season.euroleagueCode}].`
      );

      for (let i = 0; i < this.steps.length; i++) {
        const step = this.steps[i];
        const stepStartedAt = Date.now();
        this.phases = [];
        this.proposed = {};
        this.committed = {};
        this.committedUnits = [];
        this.failures.clear();
        this.currentStepId = step.id;
        this.currentStepWarnings = [];
        this.reporter.stepStarted({
          index: i + 1,
          total: this.steps.length,
          step,
        });
        this.recordInfo(`${step.id}: ${step.title}`);
        this.recordInfo(`Source: ${step.source}; writes: ${step.writes.join(', ') || 'none'}`);

        // A dependency not selected for this run can be satisfied by existing data.
        const unavailableDependencies = step.dependencies.filter((id) => unavailableSteps.has(id));
        if (unavailableDependencies.length) {
          unavailableSteps.add(step.id);
          this.reportOutcome('blocked', 0, { reason: unavailableDependencies.join(', ') });
          results.push({
            stepId: step.id,
            status: 'blocked',
            durationMs: 0,
            reason: unavailableDependencies.join(', '),
            phases: [],
          });
          this.log(
            `Skipped ${step.id}: dependency unavailable (${unavailableDependencies.join(', ')}).`
          );
          continue;
        }

        try {
          const missing: string[] = [];
          for (const [dependency, requirement] of Object.entries(
            step.persistedRequirements ?? {}
          )) {
            if (
              selected.has(dependency) ||
              requirement === 'provider_fallback' ||
              requirement === 'module_validates' ||
              requirement === 'optional'
            )
              continue;
            const input = await missingPersistedInput(
              this.context.db,
              season.seasonId,
              requirement
            );
            if (input) missing.push(input);
          }
          if (missing.length) {
            const reason = missing.join(', ');
            unavailableSteps.add(step.id);
            results.push({
              stepId: step.id,
              status: 'blocked',
              durationMs: Date.now() - stepStartedAt,
              reason,
              phases: [],
            });
            this.reportOutcome('blocked', Date.now() - stepStartedAt, { reason });
            this.log(`Skipped ${step.id}: missing persisted prerequisite (${reason}).`);
            continue;
          }
          const result = await withBiwengerRunLeague(leagueId, () => step.run(this));
          const durationMs = Date.now() - stepStartedAt;
          results.push({
            stepId: step.id,
            status: result?.status ?? 'completed',
            durationMs,
            reason: result?.reason,
            counts: result?.counts,
            proposed: this.proposed,
            committed: this.committed,
            committedUnits: this.committedUnits,
            phases: this.phases,
          });
          if (result?.status === 'blocked' || result?.status === 'conflict')
            unavailableSteps.add(step.id);
          this.reportStepCompletion(step, durationMs, result);
          if (!unavailableSteps.has(step.id)) completedStepsCount++;
        } catch (error) {
          const durationMs = Date.now() - stepStartedAt;
          const failure = this.getFailurePhase(error);
          this.reportOutcome('failed', durationMs, {
            ...failure,
            reason: failure?.phase ? `Failed during ${failure.phase}` : 'Step failed',
          });
          results.push({
            stepId: step.id,
            status: 'failed',
            durationMs,
            reason: failure?.phase,
            proposed: this.proposed,
            committed: this.committed,
            committedUnits: this.committedUnits,
            counts: this.committed,
            phases: this.phases,
          });
          if (Object.keys(this.committed).length)
            this.log(`Units committed before failure: ${JSON.stringify(this.committed)}`);
          failedSteps.push(step.id);
          unavailableSteps.add(step.id);
          this.error(`${step.id} failed.`, error, { stepId: step.id, durationMs });
          this.reporter.stepFailed({ step, durationMs, error });
        }
      }
    } catch (error) {
      this.error('Synchronization preconditions failed.', error, { stepId: 'preconditions' });
      this.reporter.preconditionsFailed({ error });
    } finally {
      if (previewClient) {
        try {
          await previewClient.query('ROLLBACK');
          previewClient.release();
        } catch (error) {
          previewClient.release(true);
          this.error('Player mapping preview could not release its transaction.', error);
        }
      }
      if (!this.hasErrors && !this.lockUnavailable && !this.previewPlayerMappings) clearCache();
      if (advisoryLock?.acquired) await advisoryLock.release();
      if (!this.runtime) await database.end();

      const totalDurationMs = Date.now() - startedAt;
      const repair = results.find((row) => row.stepId === this.selectedStep);
      incomplete = repair?.status === 'blocked' || repair?.status === 'conflict';
      if (this.hasErrors) {
        this.reporter.runFailed({
          completedSteps: completedStepsCount,
          failedStepIds: failedSteps.length ? failedSteps : ['preconditions'],
          remainingSteps: this.steps.length - completedStepsCount - failedSteps.length,
          warningsCount: this.warningsCount,
          durationMs: totalDurationMs,
        });
        this.recordInfo('Sync finished with errors.');
      } else if (repair && incomplete) {
        this.log(
          `Sync incomplete: ${repair.stepId} (${repair.status}): ${repair.reason ?? 'Step unavailable'}. Committed: ${JSON.stringify(repair.committed ?? {})}`
        );
      } else if (!this.lockUnavailable) {
        this.reporter.runCompleted({
          mode: this.mode,
          totalSteps: this.steps.length,
          succeededSteps: completedStepsCount,
          warningsCount: this.warningsCount,
          durationMs: totalDurationMs,
          seasonId: this.context.seasonId,
        });
        this.recordInfo('Sync finished successfully.');
      }
    }
    return result(this.hasErrors ? 'failed' : incomplete ? 'incomplete' : 'completed');
  }
}
