import { describe, expect, it, vi } from 'vitest';
import type { SyncManager } from '../../manager';
import { syncBiwengerSquads } from './index';

const users = [{ id: 'user-1' }, { id: 'user-2' }];

function setup(members = users, saved: { player_id: number; owner_id: string | null }[] = []) {
  const season = { status: 'active', source_league_id: '910' };
  const query = vi.fn(async (sql: string, _values?: unknown[]) => ({
    rows: sql.includes('FROM seasons')
      ? [{ ...season }]
      : sql.includes('FROM user_seasons')
        ? [...members]
        : sql.includes('SELECT player_id, owner_id')
          ? [...saved]
          : [],
  }));
  const manager = {
    context: {
      membership: { seasonId: '2025-26', leagueId: '910', ids: members.map((member) => member.id) },
      db: { totalCount: 1, query, connect: async () => ({ query, release: vi.fn() }) },
      seasonId: '2025-26',
      season: { sourceLeagueId: '910' },
    },
    phase: async (_phase: string, run: () => unknown) => run(),
    countProposed: vi.fn(),
    countCommitted: vi.fn(),
    log: vi.fn(),
  } as unknown as SyncManager;
  return { manager, query, season };
}

describe('Biwenger Squads Service', () => {
  it.each(['player', 'membership', 'league', 'season'])(
    'rejects a changed %s even on a no-op',
    async (kind) => {
      const members = [...users];
      const saved = [{ player_id: 101, owner_id: null }];
      const { manager, query, season } = setup(members, saved);
      manager.context.completeOwnershipSeason = '2025-26';
      const fetch = vi.fn(async () => {
        expect(query).toHaveBeenLastCalledWith('COMMIT');
        if (kind === 'player') saved.push({ player_id: 102, owner_id: null });
        if (kind === 'membership') members.pop();
        if (kind === 'league') season.source_league_id = '911';
        if (kind === 'season') season.status = 'frozen';
        return { data: { players: [] } };
      });
      expect((await syncBiwengerSquads(manager, { fetch })).status).toBe('conflict');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(manager.context.completeOwnershipSeason).toBeUndefined();
      expect(manager.countCommitted).not.toHaveBeenCalled();
      expect(query.mock.calls.some(([sql]) => sql.includes('INSERT INTO'))).toBe(false);
    }
  );

  it('keeps ownership intact when there are no active users', async () => {
    const { manager, query } = setup([]);
    const fetch = vi.fn();

    const result = await syncBiwengerSquads(manager, { fetch });

    expect(result.counts).toEqual({ users: 0, playersOwned: 0 });
    expect(query).toHaveBeenLastCalledWith('COMMIT');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('SELECT'), ['2025-26']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('withholds opening coverage for an unverified single member', async () => {
    const { manager } = setup([users[0]]);
    manager.context.membership = null;
    manager.context.completeOwnershipSeason = '2025-26';
    const fetch = vi.fn();
    expect((await syncBiwengerSquads(manager, { fetch })).status).toBe('blocked');
    expect(manager.context.completeOwnershipSeason).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('writes all assignments together after checking every squad', async () => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { players: [{ id: 101 }, { id: 101 }] } })
      .mockImplementationOnce(async () => {
        expect(query).toHaveBeenLastCalledWith('COMMIT');
        return { data: { players: [{ id: 102 }] } };
      });

    const result = await syncBiwengerSquads(manager, { fetch });

    expect(result.counts).toEqual({ users: 2, playersOwned: 2 });
    const statements = query.mock.calls.filter(([sql]) => sql.includes('UPDATE player_seasons'));
    expect(statements).toHaveLength(1);
    const [sql] = statements[0];
    expect(sql).toContain('WHERE existing.season_id = $1');
    expect(sql).toContain('NOT EXISTS');
    expect(sql).not.toContain('UPDATE players');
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
    expect(query).toHaveBeenLastCalledWith('COMMIT');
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
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });
});
