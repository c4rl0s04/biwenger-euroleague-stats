import { describe, expect, it, vi } from 'vitest';
import {
  getExistingPlayerIdentities,
  getLiveRounds,
  getFantasyPointLiveRounds,
  getOfficialTeamMappings,
  getRoundManagerResultCoverage,
  getRoundScheduleState,
  getSeasonActiveUserNames,
  getSeasonPlayerIds,
  hasActiveMatchesInWindow,
} from '../sync-queries';

describe('sync-queries repository', () => {
  describe('getExistingPlayerIdentities', () => {
    it('returns a Set of player IDs from query results', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockResolvedValue([{ id: 101 }, { id: 102 }, { id: 103 }]),
        }),
      };

      const result = await getExistingPlayerIdentities(mockDb as any);
      expect(result).toBeInstanceOf(Set);
      expect(result.size).toBe(3);
      expect(result.has(101)).toBe(true);
      expect(result.has(102)).toBe(true);
      expect(result.has(103)).toBe(true);
      expect(result.has(999)).toBe(false);
    });
  });

  it('only reads player IDs for season membership checks', async () => {
    const where = vi.fn().mockResolvedValue([{ id: 10 }, { id: 20 }]);
    const mockDb = {
      select: vi.fn().mockReturnValue({ from: vi.fn().mockReturnValue({ where }) }),
    };
    expect(await getSeasonPlayerIds('2025-26', mockDb as any)).toEqual(new Set([10, 20]));
    expect(mockDb.select).toHaveBeenCalledWith({ id: expect.anything() });
    expect(where).toHaveBeenCalledOnce();
  });

  describe('getSeasonActiveUserNames', () => {
    it('returns a Set of active user names filtering empty values', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              { name: 'Alice', status: 'active' },
              { name: 'Bob', status: 'active' },
              { name: '', status: 'active' },
              { name: null, status: 'active' },
            ]),
          }),
        }),
      };

      const result = await getSeasonActiveUserNames('2025-26', mockDb as any);
      expect(result).toBeInstanceOf(Set);
      expect(result.has('Alice')).toBe(true);
      expect(result.has('Bob')).toBe(true);
      expect(result.size).toBe(2);
    });
  });

  it('reads finished-round coverage through the sync PostgreSQL adapter', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [{ round_id: 5145, expected: 6, missing: 6, missing_lineups: 0 }],
    });
    expect(await getRoundManagerResultCoverage('2026-27', [5145], { query })).toEqual([
      { roundId: 5145, expected: 6, missing: 6, missingLineups: 0 },
    ]);
    const [statement, parameters] = query.mock.calls[0];
    expect(statement).toContain('as "expected"');
    expect(statement).toContain('as "missing"');
    expect(statement).toContain('full join');
    expect(parameters).toEqual(['2026-27', 5145, '2026-27', 5145]);
  });

  describe('getRoundScheduleState', () => {
    it.each([
      { allFinished: true, finishedMatches: 9, hasLiveMatch: false },
      { allFinished: false, finishedMatches: 2, hasLiveMatch: true },
    ])('returns formatted schedule state when records exist: %j', async (lifecycle) => {
      const lastDate = '2026-03-20T20:00:00.000Z';
      const firstDate = '2026-03-19T18:00:00.000Z';
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              {
                lastMatchDate: lastDate,
                firstMatchDate: firstDate,
                ...lifecycle,
                matchCount: 9,
                hasLineups: true,
              },
            ]),
          }),
        }),
      };

      const result = await getRoundScheduleState('2025-26', 1, true, mockDb as any);
      expect(result).toEqual({
        lastMatchDate: new Date(lastDate),
        firstMatchDate: new Date(firstDate),
        ...lifecycle,
        matchCount: 9,
        hasLineups: true,
      });
    });

    it('returns defaults when no rows match', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      };

      const result = await getRoundScheduleState('2025-26', 99, false, mockDb as any);
      expect(result).toEqual({
        lastMatchDate: null,
        firstMatchDate: null,
        allFinished: false,
        matchCount: 0,
        hasLineups: false,
      });
    });
  });

  describe('getLiveRounds', () => {
    it('returns formatted BiwengerRound array', async () => {
      const mockDb = {
        selectDistinct: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockResolvedValue([
                { id: 25, name: 'Jornada 25' },
                { id: 26, name: null },
              ]),
            }),
          }),
        }),
      };

      const result = await getLiveRounds('2025-26', mockDb as any);
      expect(result).toEqual([
        { id: 25, name: 'Jornada 25', status: 'active' },
        { id: 26, name: 'Round 26', status: 'active' },
      ]);
    });
  });

  describe('hasActiveMatchesInWindow', () => {
    it.each([0, 10])('reads count %i through the raw PostgreSQL adapter', async (count) => {
      const query = vi.fn().mockResolvedValue({ rows: [{ count }], rowCount: 1 });
      expect(await hasActiveMatchesInWindow('2026-27', 5136, { query })).toBe(count > 0);
      expect(query.mock.calls[0][1]).toEqual(['2026-27', 5136]);
    });

    it('returns true when count > 0', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 3 }]),
          }),
        }),
      };

      const result = await hasActiveMatchesInWindow('2025-26', 15, mockDb as any);
      expect(result).toBe(true);
    });

    it('returns false when count is 0', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 0 }]),
          }),
        }),
      };

      const result = await hasActiveMatchesInWindow('2025-26', 15, mockDb as any);
      expect(result).toBe(false);
    });
  });

  describe('getOfficialTeamMappings', () => {
    it('returns team mappings array', async () => {
      const mockDb = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              { teamId: 10, providerTeamCode: 'RMB' },
              { teamId: 20, providerTeamCode: 'FCB' },
            ]),
          }),
        }),
      };

      const result = await getOfficialTeamMappings('2025-26', mockDb as any);
      expect(result).toEqual([
        { teamId: 10, providerTeamCode: 'RMB' },
        { teamId: 20, providerTeamCode: 'FCB' },
      ]);
    });
  });
});

it('selects fantasy live rounds through the raw adapter without excluding finished matches', async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ id: 5136, name: 'Jornada 1' }] });
  expect(await getFantasyPointLiveRounds('2026-27', { query })).toEqual([
    { id: 5136, name: 'Jornada 1' },
  ]);
  const [sql, params] = query.mock.calls[0];
  expect(params).toEqual(['2026-27']);
  expect(sql).toContain("INTERVAL '24 hours'");
  expect(sql).toContain("INTERVAL '1 hour'");
  expect(sql).not.toContain("<> 'finished'");
});
