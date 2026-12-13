import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    connect: vi.fn(),
    query: vi.fn(),
    end: vi.fn(async () => {}),
  },
}));

vi.mock('../../db/client', () => ({ pool: mockDb, db: mockDb }));
vi.mock('../../db/schema-validation', () => ({
  validateSchemaReady: vi.fn(async () => {}),
}));
vi.mock('../../utils/cache', () => ({ clearCache: vi.fn() }));
vi.mock('../season-guard', () => ({
  assertSyncSeasonWritable: vi.fn(async () => ({ seasonId: '2026-27', status: 'active' })),
}));

const definition = (id: string, run: any, dependencies: string[] = []) => ({
  id,
  title: id,
  source: 'database' as const,
  writes: [],
  modes: ['routine'] as const,
  dependencies,
  run,
});

describe('SyncManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.connect.mockResolvedValue({
      query: vi.fn(async () => ({ rows: [{ locked: true, unlocked: true }] })),
      release: vi.fn(),
    });
  });

  it.each(['blocked', 'conflict'] as const)(
    'reports an isolated %s without success',
    async (status) => {
      const { SyncManager } = await import('../manager');
      const lines: string[] = [];
      const write = (line: string) => lines.push(line);
      const manager = new SyncManager({
        step: 'repair',
        useAdvisoryLock: false,
        writer: { log: write, error: write },
      });
      manager.addStep(
        definition('repair', async () => {
          manager.countProposed('rows', 1);
          return { status, reason: 'Changed baseline' };
        })
      );
      expect(await manager.run()).toMatchObject({
        status: 'incomplete',
        steps: [{ status, committed: {}, proposed: { rows: 1 } }],
      });
      expect(lines.join(' ')).toContain('Sync incomplete: repair');
      expect(lines.join(' ')).not.toContain('✓ Completed');
    }
  );
  it('reports an absent persisted prerequisite', async () => {
    const { SyncManager } = await import('../manager');
    mockDb.query.mockResolvedValueOnce({ rows: [{ ready: false }] });
    const manager = new SyncManager({ step: 'repair', useAdvisoryLock: false });
    const run = vi.fn();
    manager.addStep({
      ...definition('repair', run),
      persistedRequirements: { catalogue: 'fantasy_players' },
    });
    expect(await manager.run()).toMatchObject({
      status: 'incomplete',
      steps: [{ status: 'blocked' }],
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('runs independent steps and skips failed dependencies transitively', async () => {
    const { SyncManager } = await import('../manager');
    const terminalLines: string[] = [];
    const write = (line: string) => terminalLines.push(line);
    const manager = new SyncManager({
      useAdvisoryLock: false,
      writer: { log: write, error: write },
    });
    const fail = async () => {
      throw new Error('fixture failure');
    };
    const dependent = vi.fn();
    const transitive = vi.fn();
    const independent = vi.fn(async () => ({ summary: 'done' }));
    manager.addStep(definition('euroleague-games', fail));
    manager.addStep(definition('dependent', dependent, ['euroleague-games']));
    manager.addStep(definition('transitive', transitive, ['dependent']));
    manager.addStep(definition('biwenger-board', independent, ['outside-selected-mode']));
    manager.addStep(definition('another-failure', fail));

    await manager.run();

    expect(dependent).not.toHaveBeenCalled();
    expect(transitive).not.toHaveBeenCalled();
    expect(independent).toHaveBeenCalledOnce();
    expect(manager.hasErrors).toBe(true);
    expect(terminalLines).toContain(
      '  · Skipped dependent: dependency unavailable (euroleague-games).'
    );
    expect(terminalLines).toContain('  · Skipped transitive: dependency unavailable (dependent).');
    expect(terminalLines).toContain('Failed       euroleague-games, another-failure');
    expect(terminalLines).toContain('Not run      2');
  });

  it('returns phase failure and committed units, and leaves dependent work blocked', async () => {
    const { SyncManager } = await import('../manager');
    const manager = new SyncManager({ useAdvisoryLock: false });
    manager.addStep(
      definition('source', async (sync: InstanceType<typeof SyncManager>) => {
        await sync.phase('apply', () => sync.countCommitted('games'), 91);
        await sync.phase(
          'apply',
          () => {
            throw new Error('transaction failed');
          },
          92
        );
      })
    );
    const downstream = vi.fn();
    manager.addStep(definition('downstream', downstream, ['source']));

    const result = await manager.run();
    expect(result.status).toBe('failed');
    expect(result.steps).toMatchObject([
      {
        stepId: 'source',
        status: 'failed',
        counts: { games: 1 },
        phases: [
          { phase: 'apply', unitId: 91, status: 'completed' },
          { phase: 'apply', unitId: 92, status: 'failed' },
        ],
      },
      { stepId: 'downstream', status: 'blocked' },
    ]);
    expect(downstream).not.toHaveBeenCalled();
  });

  it('can borrow the same pool for two separate invocations', async () => {
    const { runSync } = await import('../run-sync');
    const { createEuroleagueClient } = await import('../../api/euroleague/runtime');
    const runtime = { db: mockDb as never, euroleague: createEuroleagueClient() };
    mockDb.query.mockResolvedValue({ rows: [], rowCount: 0 });
    const request = { mode: 'bootstrap', step: 'user-colors' } as const;

    const first = await runSync(request, runtime);
    const second = await runSync(request, runtime);
    expect(first.runId).not.toBe(second.runId);
    expect(first.steps).toMatchObject([{ stepId: 'user-colors', status: 'no_work' }]);
    expect(second.steps).toMatchObject([{ stepId: 'user-colors', status: 'no_work' }]);
    expect(mockDb.end).not.toHaveBeenCalled();
  });

  it('dispatches failed step details to the observability layer', async () => {
    const observability = await import('../../observability/sync-sentry');
    const spy = vi.spyOn(observability, 'captureSyncError');
    const { SyncManager } = await import('../manager');
    const manager = new SyncManager({ useAdvisoryLock: false });
    manager.addStep(
      definition('failing-step', async () => {
        throw new Error('network down');
      })
    );

    await manager.run();

    expect(spy).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        stepId: 'failing-step',
        syncMode: 'routine',
      })
    );
  });

  it('drains in-flight EuroLeague games before releasing the lock after a failure', async () => {
    const { SyncManager } = await import('../manager');
    const { run } = await import('../modules/euroleague-games/index');
    const officialStats = await import('../modules/euroleague-games/game');
    const manager = new SyncManager();
    const first = Promise.withResolvers<Awaited<ReturnType<typeof officialStats.runGame>>>();
    const second = Promise.withResolvers<Awaited<ReturnType<typeof officialStats.runGame>>>();
    const workersStarted = Promise.withResolvers<void>();
    const failure = new Error('Official game failed');
    const worker = vi
      .spyOn(officialStats, 'runGame')
      .mockReturnValueOnce(first.promise)
      .mockImplementationOnce(() => {
        workersStarted.resolve();
        return second.promise;
      })
      .mockResolvedValue({ status: 'not_available_yet' });
    const lockClient = {
      query: vi.fn(async () => ({ rows: [{ locked: true, unlocked: true }] })),
      release: vi.fn(),
    };
    mockDb.connect.mockResolvedValue(lockClient);
    mockDb.query.mockResolvedValueOnce({
      rows: [1, 2, 3].map((game_code) => ({ game_code, round_id: 1, round_name: 'Round 1' })),
    });
    const nextStep = vi.fn();
    manager.addStep(definition('euroleague-games', run));
    manager.addStep(definition('next-step', nextStep));

    const sync = manager.run();
    try {
      await workersStarted.promise;
      first.reject(failure);
      await new Promise<void>((resolve) => setImmediate(resolve));

      expect(lockClient.query).toHaveBeenCalledTimes(1);
      expect(lockClient.release).not.toHaveBeenCalled();
      expect(mockDb.end).not.toHaveBeenCalled();
    } finally {
      second.resolve({ status: 'not_available_yet' });
      await sync;
      const startedGames = worker.mock.calls.map(([, gameCode]) => gameCode);
      worker.mockRestore();
      expect(startedGames).toEqual([1, 2, 3]);
    }
    expect(lockClient.query).toHaveBeenLastCalledWith(
      expect.stringContaining('pg_advisory_unlock'),
      [manager.lockKey]
    );
    expect(lockClient.release).toHaveBeenCalledOnce();
    expect(mockDb.end).toHaveBeenCalledOnce();
    expect(nextStep).toHaveBeenCalledOnce();
    expect(manager.hasErrors).toBe(true);
    expect(manager.logs.find((entry) => entry.type === 'error')?.error).toMatchObject({
      cause: failure,
    });
  });

  it('skips all work when the shared advisory lock is unavailable', async () => {
    const lockClient = {
      query: vi.fn(async () => ({ rows: [{ locked: false }] })),
      release: vi.fn(),
    };
    mockDb.connect.mockResolvedValue(lockClient);
    const { SyncManager } = await import('../manager');
    const manager = new SyncManager({ useAdvisoryLock: true });
    const run = vi.fn(async () => ({ summary: 'done' }));
    manager.addStep(definition('never', run));

    await manager.run();

    expect(run).not.toHaveBeenCalled();
    expect(manager.lockUnavailable).toBe(true);
    expect(manager.hasErrors).toBe(false);
    expect(lockClient.release).toHaveBeenCalledOnce();
  });

  it('logs the declared source, writes and result counts to diagnostic logs and reporter', async () => {
    const terminalLines: string[] = [];
    const writer = {
      log: (line: string) => terminalLines.push(line),
      error: (line: string) => terminalLines.push(line),
    };
    const { SyncManager } = await import('../manager');
    const manager = new SyncManager({ useAdvisoryLock: false, writer });
    manager.addStep({
      ...definition(
        'visible-step',
        vi.fn(async () => ({ summary: 'stored', counts: { rows: 2 } }))
      ),
      source: 'euroleague',
      writes: ['official_games'],
    });

    await manager.run();

    const output = manager.logs.map((entry) => entry.message).join('\n');
    expect(output).toContain('Source: euroleague; writes: official_games');
    expect(output).toContain('Counts: {"rows":2}');

    const terminalOutput = terminalLines.join('\n');
    expect(terminalOutput).toContain('Source     EuroLeague');
    expect(terminalOutput).toContain('Writes     official_games');
    expect(terminalOutput).toContain('  Rows       2');
    expect(terminalOutput).toContain('stored');
    expect(terminalOutput).toContain('SYNC COMPLETE');
  });

  it('uses read-only schema validation in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const schema = await import('../../db/schema-validation');
    const { SyncManager } = await import('../manager');
    const manager = new SyncManager({ useAdvisoryLock: false });

    await manager.run();

    expect(schema.validateSchemaReady).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  });

  describe('warnings reporting', () => {
    it('renders manager.warn() as a warning, stores in logs, increments count, and remains non-fatal', async () => {
      const terminalLines: string[] = [];
      const writer = {
        log: (line: string) => terminalLines.push(line),
        error: (line: string) => terminalLines.push(line),
      };
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false, writer });

      const step1 = vi.fn(async (m: any) => {
        m.warn('Inserted 2 transfers with missing players');
        return { summary: 'step 1 done' };
      });
      const step2 = vi.fn(async () => ({ summary: 'step 2 done' }));

      manager.addStep(definition('step-1', step1));
      manager.addStep(definition('step-2', step2));

      await manager.run();

      // Non-fatal: both steps ran
      expect(step1).toHaveBeenCalledOnce();
      expect(step2).toHaveBeenCalledOnce();
      expect(manager.hasErrors).toBe(false);

      // Preserved in logs with type: warning
      const warnLogs = manager.logs.filter((l) => l.type === 'warning');
      expect(warnLogs).toHaveLength(1);
      expect(warnLogs[0].message).toBe('Inserted 2 transfers with missing players');

      // Rendered in terminal output
      const terminalOutput = terminalLines.join('\n');
      expect(terminalOutput).toContain('  ! Inserted 2 transfers with missing players');

      // Final summary reflects warning count
      expect(manager.warningsCount).toBe(1);
      expect(terminalOutput).toContain('Warnings    1');
    });

    it('counts existing result.warnings and renders them in step completion', async () => {
      const terminalLines: string[] = [];
      const writer = {
        log: (line: string) => terminalLines.push(line),
        error: (line: string) => terminalLines.push(line),
      };
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false, writer });

      manager.addStep(
        definition(
          'catalog-step',
          vi.fn(async () => ({
            summary: 'catalog done',
            warnings: ['Optional details unavailable for player John Doe'],
          }))
        )
      );

      await manager.run();

      expect(manager.hasErrors).toBe(false);
      expect(manager.warningsCount).toBe(1);

      const terminalOutput = terminalLines.join('\n');
      expect(terminalOutput).toContain('Warnings');
      expect(terminalOutput).toContain('  ! Optional details unavailable for player John Doe');
      expect(terminalOutput).toContain('Warnings    1');
    });

    it('does not double-count when a warning is both emitted via manager.warn() and returned in result.warnings', async () => {
      const terminalLines: string[] = [];
      const writer = {
        log: (line: string) => terminalLines.push(line),
        error: (line: string) => terminalLines.push(line),
      };
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false, writer });

      manager.addStep(
        definition(
          'dual-warn-step',
          vi.fn(async (m: any) => {
            m.warn('Player review required: John Doe (JDOE)');
            return {
              summary: 'done',
              warnings: ['Player review required: John Doe (JDOE)', 'Additional separate warning'],
            };
          })
        )
      );

      await manager.run();

      expect(manager.hasErrors).toBe(false);
      // Exactly 2 warnings: the emitted one + the additional separate one (not 3)
      expect(manager.warningsCount).toBe(2);

      const terminalOutput = terminalLines.join('\n');
      expect(terminalOutput).toContain('Warnings    2');

      // The emitted warning should appear once as immediate warning `  ! Player review required...`
      // and not duplicated in the Warnings section
      const countEmitted = (terminalOutput.match(/Player review required: John Doe/g) || []).length;
      expect(countEmitted).toBe(1);
    });
  });

  describe('cache invalidation lifecycle', () => {
    it('calls clearCache() when all sync steps complete successfully', async () => {
      const cache = await import('../../utils/cache');
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false });
      manager.addStep(
        definition(
          'success-step',
          vi.fn(async () => ({ summary: 'ok' }))
        )
      );

      await manager.run();

      expect(manager.hasErrors).toBe(false);
      expect(cache.clearCache).toHaveBeenCalledOnce();
    });

    it('does not call clearCache() if a sync step throws an error', async () => {
      const cache = await import('../../utils/cache');
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false });
      manager.addStep(
        definition(
          'failing-step',
          vi.fn(async () => {
            throw new Error('Database write failure');
          })
        )
      );

      await manager.run();

      expect(manager.hasErrors).toBe(true);
      expect(cache.clearCache).not.toHaveBeenCalled();
    });

    it('does not call clearCache() if preconditions fail', async () => {
      const seasonGuard = await import('../season-guard');
      vi.mocked(seasonGuard.assertSyncSeasonWritable).mockRejectedValueOnce(
        new Error('Season is frozen')
      );
      const cache = await import('../../utils/cache');
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: false });
      manager.addStep(
        definition(
          'step-1',
          vi.fn(async () => ({ summary: 'ok' }))
        )
      );

      await manager.run();

      expect(manager.hasErrors).toBe(true);
      expect(cache.clearCache).not.toHaveBeenCalled();
    });

    it('does not call clearCache() when the advisory lock is unavailable', async () => {
      const lockClient = {
        query: vi.fn(async () => ({ rows: [{ locked: false }] })),
        release: vi.fn(),
      };
      mockDb.connect.mockResolvedValue(lockClient);
      const cache = await import('../../utils/cache');
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ useAdvisoryLock: true });
      manager.addStep(
        definition(
          'never',
          vi.fn(async () => ({ summary: 'ok' }))
        )
      );

      await manager.run();

      expect(manager.lockUnavailable).toBe(true);
      expect(cache.clearCache).not.toHaveBeenCalled();
    });
  });
  it('closes the pool and reports failure when lock acquisition rejects', async () => {
    const client = {
      query: vi.fn().mockRejectedValue(new Error('lock query failed')),
      release: vi.fn(),
    };
    mockDb.connect.mockResolvedValue(client);
    const { SyncManager } = await import('../manager');
    const cache = await import('../../utils/cache');
    const schema = await import('../../db/schema-validation');
    const run = vi.fn();
    const manager = new SyncManager();
    manager.addStep(definition('never', run));
    await manager.run();
    expect(manager.hasErrors).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(schema.validateSchemaReady).not.toHaveBeenCalled();
    expect(cache.clearCache).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalledWith(true);
    expect(mockDb.end).toHaveBeenCalledOnce();
  });

  it.each(['routine', 'bootstrap', 'live'] as const)(
    'uses the same lock and closes skipped %s runs',
    async (mode) => {
      const client = {
        query: vi.fn().mockResolvedValue({ rows: [{ locked: false }] }),
        release: vi.fn(),
      };
      mockDb.connect.mockResolvedValue(client);
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager({ mode });
      await manager.run();
      expect(client.query).toHaveBeenCalledExactlyOnceWith(
        'SELECT pg_try_advisory_lock($1) AS locked',
        [823744]
      );
      expect(mockDb.end).toHaveBeenCalledOnce();
      expect(manager.logs.some((entry) => entry.message === 'Sync finished successfully.')).toBe(
        false
      );
    }
  );

  it.each([false, true])(
    'releases the lock before ending the pool after step failure=%s',
    async (fails) => {
      const events: string[] = [];
      const client = {
        query: vi.fn(async (sql: string) => {
          events.push(sql);
          return { rows: [{ locked: true, unlocked: true }] };
        }),
        release: vi.fn(() => {
          events.push('release');
        }),
      };
      mockDb.connect.mockResolvedValue(client);
      mockDb.end.mockImplementationOnce(async () => {
        events.push('end');
      });
      const { SyncManager } = await import('../manager');
      const manager = new SyncManager();
      manager.addStep(
        definition('step', async () => {
          if (fails) throw new Error('step failed');
        })
      );
      await manager.run();
      expect(manager.hasErrors).toBe(fails);
      expect(events.slice(-3)).toEqual([
        'SELECT pg_advisory_unlock($1) AS unlocked',
        'release',
        'end',
      ]);
    }
  );
});
