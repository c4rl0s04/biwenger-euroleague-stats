import * as scheduled from '@/features/provider/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncManager } from '../../manager';
import { syncBiwengerSquads } from './index';

const users = [{ id: '1' }, { id: '2' }];

function league(sizes: number[]) {
  return {
    data: {
      id: 910,
      users,
      standings: users.map(({ id }, i) => ({ id, name: 'Example', teamSize: sizes[i] })),
    },
  };
}
function setup(
  members = users,
  saved: { player_id: number; owner_id: string | null }[] = [],
  sizes = [1, 1]
) {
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
      membership: {
        seasonId: '2025-26',
        leagueId: '910',
        actor: '1',
        sizes: new Map(members.map(({ id }, i) => [id, sizes[i]])),
      },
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
  beforeEach(() => {
    vi.stubEnv('BIWENGER_USER_ID', '1');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it.each(['player', 'membership', 'league', 'season'])(
    'rejects a changed %s even on a no-op',
    async (kind) => {
      const members = [...users];
      const saved = [{ player_id: 101, owner_id: null }];
      const { manager, query, season } = setup(members, saved, [0, 0]);
      manager.context.completeOwnershipSeason = '2025-26';
      const fetch = vi.fn(async (endpoint: string) => {
        expect(query).toHaveBeenLastCalledWith('COMMIT');
        if (kind === 'player') saved.push({ player_id: 102, owner_id: null });
        if (kind === 'membership') members.pop();
        if (kind === 'league') season.source_league_id = '911';
        if (kind === 'season') season.status = 'frozen';
        return { data: { id: endpoint.split('/')[2].split('?')[0], players: [] } };
      });
      expect(
        (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([0, 0]) }))
          .status
      ).toBe('conflict');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(manager.context.completeOwnershipSeason).toBeUndefined();
      expect(manager.countCommitted).not.toHaveBeenCalled();
      expect(query.mock.calls.some(([sql]) => sql.includes('INSERT INTO'))).toBe(false);
    }
  );

  it('keeps ownership intact when there are no active users', async () => {
    const { manager, query } = setup([]);
    const fetch = vi.fn();

    const result = await syncBiwengerSquads(manager, {
      fetch,
      fetchLeague: async () => league([1, 1]),
    });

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
    expect(
      (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([1, 1]) })).status
    ).toBe('blocked');
    expect(manager.context.completeOwnershipSeason).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('writes all assignments together after checking every squad', async () => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [{ id: 101 }, { id: 101 }] } })
      .mockImplementationOnce(async () => {
        expect(query).toHaveBeenLastCalledWith('COMMIT');
        return { data: { id: 2, players: [{ id: 102 }] } };
      });

    const result = await syncBiwengerSquads(manager, {
      fetch,
      fetchLeague: async () => league([1, 1]),
    });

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
        { player_id: 101, owner_id: '1' },
        { player_id: 102, owner_id: '2' },
      ]),
    ]);
  });

  it.each([
    ['wrong manager', { data: { id: 3, players: [{ id: 102 }] } }],
    ['partial', { partial: true, data: { id: 2, players: [{ id: 102 }] } }],
    ['wrong league', { leagueId: 911, data: { id: 2, players: [{ id: 102 }] } }],
    ['truncated', { data: { id: 2, players: [] } }],
    ['oversized', { data: { id: 2, players: [{ id: 102 }, { id: 103 }] } }],
  ])('blocks %s before publication', async (_, last) => {
    const { manager } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [{ id: 101 }] } })
      .mockResolvedValueOnce(last);
    expect(
      (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([1, 1]) })).status
    ).toBe('blocked');
    expect(manager.context.completeOwnershipSeason).toBeUndefined();
    expect(manager.countCommitted).not.toHaveBeenCalled();
  });
  it.each([
    [0, 2],
    [2, 0],
    [1, -1],
  ])('blocks final sizes %s and %s', async (a, b) => {
    const { manager } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [{ id: 101 }] } })
      .mockResolvedValueOnce({ data: { id: 2, players: [{ id: 102 }] } });
    expect(
      (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([a, b]) })).status
    ).toBe('blocked');
    expect(manager.context.completeOwnershipSeason).toBeUndefined();
  });
  it('accepts a verified full roster when clearing the last owner', async () => {
    const { manager } = setup(users, [{ player_id: 101, owner_id: '1' }], [0, 0]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [] } })
      .mockResolvedValueOnce({ data: { id: 2, players: [] } });
    vi.spyOn(scheduled, 'readScheduledSnapshot').mockImplementation(async (read, scope) => ({
      payload: await read(),
      verifiedScope: scope.resource === 'squad' ? scope : undefined,
    }));
    expect(
      (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([0, 0]) })).status
    ).toBe('updated');
    expect(manager.context.completeOwnershipSeason).toBe('2025-26');
  });
  it.each([false, true])('guards a zero-size roster with existing ownership %s', async (owned) => {
    const { manager } = setup(users, owned ? [{ player_id: 101, owner_id: '1' }] : [], [0, 0]);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [] } })
      .mockResolvedValueOnce({ data: { id: 2, players: [] } });
    expect(
      (await syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([0, 0]) })).status
    ).toBe(owned ? 'blocked' : 'unchanged');
    expect(manager.context.completeOwnershipSeason).toBe(owned ? undefined : '2025-26');
  });

  it.each([
    ['a missing players list', { data: {} }],
    ['a malformed player', { data: { players: [{ id: null }] } }],
    ['a conflicting owner', { data: { id: 2, players: [{ id: 101 }] } }],
  ])('keeps ownership intact after %s in the last squad', async (_case, payload) => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [{ id: 101 }] } })
      .mockResolvedValueOnce(payload);

    await expect(
      syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([1, 1]) })
    ).rejects.toThrow('Failed to synchronize squad for user 2.');
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('keeps ownership intact when the last request fails', async () => {
    const { manager, query } = setup();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: { id: 1, players: [{ id: 101 }] } })
      .mockRejectedValueOnce(new Error('Provider unavailable'));

    await expect(
      syncBiwengerSquads(manager, { fetch, fetchLeague: async () => league([1, 1]) })
    ).rejects.toMatchObject({
      cause: { message: 'Provider unavailable' },
    });
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });
});
