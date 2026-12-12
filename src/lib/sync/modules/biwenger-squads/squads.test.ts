import { describe, expect, it, vi } from 'vitest';
import type { SyncManager } from '../../manager';
import { syncBiwengerSquads } from './index';

const users = [{ id: 'user-1' }, { id: 'user-2' }];

function setup(members = users, saved: { player_id: number; owner_id: string }[] = []) {
  const query = vi.fn(async (sql: string, _values?: unknown[]) => ({
    rows: sql.includes('FROM user_seasons')
      ? members
      : sql.includes('SELECT player_id, owner_id')
        ? saved
        : [],
  }));
  const manager = {
    context: {
      db: { query, connect: async () => ({ query, release: vi.fn() }) },
      seasonId: '2025-26',
    },
    phase: async (_phase: string, run: () => unknown) => run(),
    countProposed: vi.fn(),
    countCommitted: vi.fn(),
    log: vi.fn(),
  } as unknown as SyncManager;
  return { manager, query };
}

describe('Biwenger Squads Service', () => {
  it('keeps ownership intact when there are no active users', async () => {
    const { manager, query } = setup([]);
    const fetch = vi.fn();

    const result = await syncBiwengerSquads(manager, { fetch });

    expect(result.counts).toEqual({ users: 0, playersOwned: 0 });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('SELECT'), ['2025-26']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('writes all assignments together after checking every squad', async () => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { players: [{ id: 101 }, { id: 101 }] } })
      .mockImplementationOnce(async () => {
        expect(query).toHaveBeenCalledTimes(1);
        return { data: { players: [{ id: 102 }] } };
      });

    const result = await syncBiwengerSquads(manager, { fetch });

    expect(result.counts).toEqual({ users: 2, playersOwned: 2 });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO player_seasons'), [
      '2025-26',
      JSON.stringify([
        { player_id: 101, owner_id: 'user-1' },
        { player_id: 102, owner_id: 'user-2' },
      ]),
    ]);
  });

  it('clears ownership when all fetched squads are explicitly empty', async () => {
    const { manager, query } = setup(users, [{ player_id: 101, owner_id: 'user-1' }]);
    const fetch = vi.fn().mockResolvedValue({ data: { players: [] } });

    const result = await syncBiwengerSquads(manager, { fetch });

    expect(result.counts).toEqual({ users: 2, playersOwned: 0 });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('SET owner_id = NULL'), [
      '2025-26',
      '[]',
    ]);
  });

  it.each([
    ['a missing players list', { data: {} }],
    ['a malformed player', { data: { players: [{ id: null }] } }],
    ['a conflicting owner', { data: { players: [{ id: 101 }] } }],
  ])('keeps ownership intact after %s in the last squad', async (_case, payload) => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { players: [{ id: 101 }] } })
      .mockResolvedValueOnce(payload);

    await expect(syncBiwengerSquads(manager, { fetch })).rejects.toThrow(
      'Failed to synchronize squad for user user-2.'
    );
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('keeps ownership intact when the last request fails', async () => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { players: [{ id: 101 }] } })
      .mockRejectedValueOnce(new Error('Provider unavailable'));

    await expect(syncBiwengerSquads(manager, { fetch })).rejects.toMatchObject({
      cause: { message: 'Provider unavailable' },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });
});
