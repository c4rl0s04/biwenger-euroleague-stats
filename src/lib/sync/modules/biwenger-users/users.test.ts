import * as scheduled from '@/features/provider/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncBiwengerUsers } from './index';

describe('Biwenger Users Service', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it('throws when seasonId is missing', async () => {
    const manager: any = {
      context: { db: {} },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };
    await expect(syncBiwengerUsers(manager)).rejects.toThrow(
      'Canonical sync season was not resolved before user ingestion.'
    );
  });

  const standings = [{ id: 10, name: 'Alice' }];
  it.each([
    { error: { message: 'private error' }, data: { standings } },
    { status: 400, data: { standings } },
    { success: false, data: { standings } },
    { id: 911, data: { id: 910, standings } },
    { data: { id: 911, standings } },
    { data: { leagueId: 911, standings } },
    { seasonId: '2024-25', data: { standings } },
    { data: { season: { id: '2024-25' }, standings } },
    { data: { standings: [] } },
    { data: {} },
    {
      data: {
        standings: [
          { id: 10, name: 'Alice' },
          { id: 20, name: null },
        ],
      },
    },
    { data: { standings: [{ id: {}, name: 'Alice' }] } },
  ])('rejects empty or malformed standings before preparing mutations', async (payload) => {
    const manager = {
      context: { db: null, seasonId: '2025-26', season: { sourceLeagueId: '910' } },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };
    const prepareMutations = vi.fn();

    await expect(
      syncBiwengerUsers(manager as unknown as Parameters<typeof syncBiwengerUsers>[0], {
        fetchLeague: async () => payload,
        prepareMutations,
      })
    ).rejects.toMatchObject({
      message: 'Failed to synchronize Biwenger users.',
      cause: { message: 'Biwenger returned empty or invalid league standings.' },
    });
    expect(prepareMutations).not.toHaveBeenCalled();
  });

  it.each([
    { ids: [10, 20], actor: '10', accept: true },
    { ids: [20, 10], actor: '10', accept: true },
    { ids: [10, 10], actor: '10', accept: false },
    { ids: [10, 30], actor: '10', accept: false },
    { ids: [10, 20], actor: '30', accept: false },
  ])('checks membership before reactivating a manager %o', async ({ ids, actor, accept }) => {
    vi.stubEnv('BIWENGER_USER_ID', actor);
    const upsertUser = vi.fn();
    const manager = {
      context: { db: {}, seasonId: '2025-26', season: { sourceLeagueId: '910' } },
      phase: async (_: string, fn: () => unknown) => fn(),
      log: vi.fn(),
      countCommitted: vi.fn(),
      countProposed: vi.fn(),
    };
    const result = await syncBiwengerUsers(
      manager as unknown as Parameters<typeof syncBiwengerUsers>[0],
      {
        fetchLeague: async () => ({
          data: {
            id: 910,
            users: ids.map((id) => ({ id })),
            standings: [...standings, { id: 20, name: 'Bob' }],
          },
        }),
        readState: async () => [
          { id: '20', status: 'inactive', name: 'Bob', global_name: 'Bob', icon: null },
        ],
        prepareMutations: () => ({
          upsertUser,
          markSeasonUsersInactiveExcept: vi.fn(),
        }),
      }
    );
    expect(result.status).toBe(accept ? 'updated' : 'blocked');
    expect(upsertUser).toHaveBeenCalledTimes(accept ? 2 : 0);
  });

  it('upserts standings users and marks others inactive', async () => {
    vi.stubEnv('BIWENGER_USER_ID', '10');
    const mockUpsertUser = vi.fn().mockResolvedValue(undefined);
    const mockMarkInactive = vi.fn().mockResolvedValue(undefined);

    const mockMutations: any = {
      upsertUser: mockUpsertUser,
      markSeasonUsersInactiveExcept: mockMarkInactive,
    };

    const manager: any = {
      context: { db: {}, seasonId: '2025-26', season: { sourceLeagueId: '910' } },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };

    const mockFetchLeague = vi.fn().mockResolvedValue({
      id: 910,
      leagueId: '910',
      seasonId: '2025-26',
      data: {
        id: 910,
        users: [{ id: 10 }, { id: 20 }],
        standings: [
          { id: 10, name: 'Alice', icon: 'avatars/10.png' },
          { id: '20', name: 'Bob', icon: null },
        ],
      },
    });

    // Simulate an adapter with a documented complete source.
    const reader = vi
      .spyOn(scheduled, 'readScheduledSnapshot')
      .mockImplementation(async (read, verifiedScope) => ({
        payload: await read(),
        verifiedScope,
      }));
    const result = await syncBiwengerUsers(manager, {
      fetchLeague: mockFetchLeague,
      readState: async () => [
        { id: '30', name: 'Former', global_name: 'Former', icon: null, status: 'active' },
      ],
      prepareMutations: () => mockMutations,
    });

    reader.mockRestore();
    expect(mockUpsertUser).toHaveBeenCalledTimes(2);
    expect(mockUpsertUser).toHaveBeenCalledWith({
      id: '10',
      name: 'Alice',
      icon: 'https://cdn.biwenger.com/avatars/10.png',
    });
    expect(mockUpsertUser).toHaveBeenCalledWith({
      id: '20',
      name: 'Bob',
      icon: null,
    });
    expect(mockMarkInactive).toHaveBeenCalledWith(['10', '20']);
    expect(result.counts.users).toBe(2);
  });
});
