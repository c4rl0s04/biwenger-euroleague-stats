import { describe, expect, it, vi } from 'vitest';
import { syncBiwengerLineups } from './service';

describe('Biwenger Lineups Service', () => {
  it('skips processing when round is neither finished nor active', async () => {
    const manager: any = {
      context: { db: {}, seasonId: '2025-26' },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };

    const result = await syncBiwengerLineups(manager, {
      id: 1,
      name: 'Jornada 1',
      status: 'scheduled',
    });

    expect(result.insertedCount).toBe(0);
    expect(manager.log).toHaveBeenCalledWith('Skipping lineups (round not finished/active).');
  });

  it('syncs users, round points and lineups for a finished round', async () => {
    const mockUpsertUser = vi.fn().mockResolvedValue(undefined);
    const mockUpsertUserRound = vi.fn().mockResolvedValue(undefined);
    const mockDeleteUserLineup = vi.fn().mockResolvedValue(undefined);
    const mockUpsertLineup = vi.fn().mockResolvedValue(undefined);

    const manager: any = {
      context: { db: {}, seasonId: '2025-26' },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
      resolveRoundId: vi.fn((r) => r.id),
    };

    const mockFetchRoundsLeague = vi.fn().mockResolvedValue({
      data: {
        round: {
          standings: [
            {
              id: 1,
              name: 'Alice',
              lineup: {
                count: true,
                type: '5+1',
                points: 88,
                captain: { id: 101 },
                players: [101, 102, 103, 104, 105, 106],
              },
            },
          ],
        },
      },
    });

    const result = await syncBiwengerLineups(
      manager,
      { id: 1, name: 'Jornada 1', status: 'finished' },
      {
        replaceSnapshot: async (_db, _seasonId, userId, roundId, rows, result, user) => {
          await mockUpsertUser(user);
          await mockUpsertUserRound(result);
          await mockDeleteUserLineup({ user_id: userId, round_id: roundId });
          for (const row of rows) await mockUpsertLineup(row);
        },
        fetchRoundsLeague: mockFetchRoundsLeague,
        readSnapshots: async () => new Map(),
        readKnownPlayers: async () => new Set([101, 102, 103, 104, 105, 106]),
      }
    );

    expect(mockUpsertUser).toHaveBeenCalledWith({ id: '1', name: 'Alice' });
    expect(mockUpsertUserRound).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: '1',
        round_id: 1,
        points: 88,
        participated: true,
      })
    );
    expect(mockDeleteUserLineup).toHaveBeenCalledWith({ user_id: '1', round_id: 1 });
    expect(mockUpsertLineup).toHaveBeenCalledTimes(6);
    expect(result.insertedCount).toBe(6);
  });
});

describe('round snapshot validation', () => {
  const manager = {
    context: { db: {}, seasonId: '2026-27' },
    phase: async (_phase: string, run: () => unknown) => run(),
    countProposed: vi.fn(),
    countCommitted: vi.fn(),
    log: vi.fn(),
    warn: vi.fn(),
    resolveRoundId: () => 5142,
  };
  const round = { id: 900, name: 'Jornada 7', status: 'active' };
  function dependencies(lineup: unknown) {
    return {
      fetchRoundsLeague: vi.fn(async () => ({
        data: { round: { standings: [{ id: 1, name: 'Alice', lineup }] } },
      })),
      replaceSnapshot: vi.fn(async () => {}),
      readSnapshots: async () => new Map(),
      readKnownPlayers: async () => new Set([101, 103, 104, 105, 106]),
    };
  }
  it('publishes live lineup slots when Biwenger reports a boolean count', async () => {
    const deps = dependencies({
      count: true,
      players: [101, null, 103, 104, 105, 106, null, null, null, null],
      captain: 101,
    });
    const result = await syncBiwengerLineups(manager as never, round, deps);

    expect(result.acceptedLineups).toBe(1);
    expect(result.persistedResults).toBe(0);
    expect(deps.replaceSnapshot).toHaveBeenCalledWith(
      {},
      '2026-27',
      '1',
      5142,
      expect.arrayContaining([expect.objectContaining({ player_id: 101, is_captain: true })]),
      undefined,
      { id: '1', name: 'Alice' },
      { rows: [], result: null }
    );
  });

  it.each([
    { count: true, players: [101], points: 15, participated: true, expectedPoints: 15 },
    { count: false, players: [], points: undefined, participated: false, expectedPoints: 0 },
  ])(
    'publishes a finished result when Biwenger reports count $count',
    async ({ count, players, points, participated, expectedPoints }) => {
      const deps = dependencies({ count, players, points });
      await syncBiwengerLineups(manager as never, { ...round, status: 'finished' }, deps);

      expect(deps.replaceSnapshot).toHaveBeenCalledWith(
        {},
        '2026-27',
        '1',
        5142,
        expect.any(Array),
        expect.objectContaining({ participated, points: expectedPoints }),
        { id: '1', name: 'Alice' },
        { rows: [], result: null }
      );
    }
  );

  it.each([0, 1, 6, 'true', null])(
    'rejects a non-boolean participation value %j before writing',
    async (count) => {
      const deps = dependencies({ count, players: [101], points: 15 });
      const result = await syncBiwengerLineups(
        manager as never,
        { ...round, status: 'finished' },
        deps
      );
      expect(result.acceptedLineups).toBe(0);
      expect(manager.warn).toHaveBeenCalledWith(expect.stringContaining('lineup.count'));
      expect(deps.replaceSnapshot).not.toHaveBeenCalled();
    }
  );

  it('keeps the lineup without assigning a final result when participation is absent', async () => {
    const deps = dependencies({ players: [101], points: 15 });
    const result = await syncBiwengerLineups(
      manager as never,
      { ...round, status: 'finished' },
      deps
    );
    expect(result.acceptedLineups).toBe(1);
    expect(result.persistedResults).toBe(0);
    expect(deps.replaceSnapshot).toHaveBeenCalledWith(
      {},
      '2026-27',
      '1',
      5142,
      expect.arrayContaining([expect.objectContaining({ player_id: 101 })]),
      undefined,
      { id: '1', name: 'Alice' },
      { rows: [], result: null }
    );
  });

  it('retains a missing snapshot rather than deleting the saved squad', async () => {
    const deps = dependencies(undefined);
    await syncBiwengerLineups(manager as never, round, deps);
    expect(deps.replaceSnapshot).not.toHaveBeenCalled();
  });
  it.each([
    [101, 101],
    [101, -2],
    [101, 'bad'],
  ])('rejects malformed player slots %j before replacement', async (left, right) => {
    const deps = dependencies({ players: [left, right] });
    const result = await syncBiwengerLineups(manager as never, round, deps);
    expect(result.acceptedLineups).toBe(0);
    expect(deps.replaceSnapshot).not.toHaveBeenCalled();
  });
  it('preserves slot roles around an empty starter and resolves scalar captain IDs', async () => {
    const deps = dependencies({ players: [101, null, 103, 104, 105, 106], captain: 101 });
    await syncBiwengerLineups(manager as never, round, deps);
    expect(deps.replaceSnapshot).toHaveBeenCalledWith(
      {},
      '2026-27',
      '1',
      5142,
      expect.arrayContaining([
        expect.objectContaining({ player_id: 101, is_captain: true, role: 'titular' }),
        expect.objectContaining({ player_id: 106, role: '6th_man' }),
      ]),
      undefined,
      { id: '1', name: 'Alice' },
      { rows: [], result: null }
    );
  });
});

it.each([
  [5158, 5208],
  [5208, 5158],
])('reconciles round aliases starting with %i before publication', async (first, second) => {
  const manager = {
    context: { db: {}, seasonId: '2026-27' },
    phase: async (_phase: string, fn: () => unknown) => fn(),
    warn: vi.fn(),
    countCommitted: vi.fn(),
    countProposed: vi.fn(),
  };
  const replaceSnapshot = vi.fn();
  const member = (id: number, points: number) => ({
    id,
    name: 'A',
    lineup: { count: true, points, players: [1, 2, 3, 4, 5] },
  });
  const deps = {
    fetchRoundsLeague: async (id: number) => ({
      data: {
        round: {
          standings: [member(1, id), member(2, 30), ...(id === 5158 ? [member(3, 10)] : [])],
        },
      },
    }),
    readKnownPlayers: async () => new Set([1, 2, 3, 4, 5]),
    readSnapshots: async () => new Map(),
    replaceSnapshot,
  };
  const result = await syncBiwengerLineups(
    manager as never,
    {
      id: 5158,
      name: 'Jornada 23',
      status: 'finished',
      sources: [first, second].map((id) => ({ id, postponed: false })),
    },
    deps
  );
  expect(result).toMatchObject({ fetchedManagers: 3, acceptedLineups: 2, changed: 2 });
  expect(replaceSnapshot.mock.calls.map((call) => call[2])).toEqual(['2', '3']);
  expect(manager.warn).toHaveBeenCalledWith(expect.stringContaining('conflicting sources'));
});

it('isolates an invalid captain and duplicate manager while publishing a healthy lineup', async () => {
  const manager = {
    context: { db: {}, seasonId: '2026-27' },
    phase: async (_phase: string, fn: () => unknown) => fn(),
    warn: vi.fn(),
    countCommitted: vi.fn(),
    countProposed: vi.fn(),
  };
  const member = (id: number, captain: number) => ({
    id,
    name: 'M',
    lineup: { count: true, points: 15, captain, players: [1, 2, 3, 4, 5] },
  });
  const replaceSnapshot = vi.fn();
  const result = await syncBiwengerLineups(
    manager as never,
    { id: 1, name: 'Jornada 1', status: 'finished' },
    {
      fetchRoundsLeague: async () => ({
        data: { round: { standings: [member(1, 9), member(2, 1), member(3, 1), member(3, 2)] } },
      }),
      readKnownPlayers: async () => new Set([1, 2, 3, 4, 5]),
      readSnapshots: async () => new Map(),
      replaceSnapshot,
    }
  );
  expect(result).toMatchObject({ fetchedManagers: 3, acceptedLineups: 1 });
  expect(replaceSnapshot.mock.calls.map((call) => call[2])).toEqual(['2']);
  expect(manager.warn).toHaveBeenCalledTimes(2);
});
