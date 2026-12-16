import { describe, expect, it, vi } from 'vitest';
import type { SyncManager } from '../../manager';
import { resolveMarketDate, syncBiwengerMarket } from './index';

describe('Biwenger Market Service', () => {
  describe('resolveMarketDate', () => {
    it.each([
      ['winter: 04:59 Madrid', '2026-11-17T03:59:59Z', '2026-11-16'],
      ['winter: 05:00 Madrid', '2026-11-17T04:00:00Z', '2026-11-17'],
      ['summer: 04:59 Madrid', '2026-07-01T02:59:59Z', '2026-06-30'],
      ['summer: 05:00 Madrid', '2026-07-01T03:00:00Z', '2026-07-01'],
      ['spring clock change: 05:00 Madrid', '2026-03-29T03:00:00Z', '2026-03-29'],
      ['autumn clock change: 04:59 Madrid', '2026-10-25T03:59:59Z', '2026-10-24'],
      ['New Year: midnight Madrid', '2026-12-31T23:00:00Z', '2026-12-31'],
    ])('returns the market date at %s', (_case, instant, expected) => {
      expect(resolveMarketDate(new Date(instant))).toBe(expected);
    });
  });

  describe('syncBiwengerMarket', () => {
    const query = vi.fn();
    const manager = {
      context: {
        db: { query, connect: async () => ({ query, release: vi.fn() }) },
        seasonId: '2025-26',
        season: { sourceLeagueId: '910' },
      },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    } as unknown as SyncManager;

    it.each([
      { success: true, status: 200, raw: 'unexpected success body' },
      { status: 503, data: { sales: [] } },
      { error: 'private error', data: { sales: [] } },
      { success: false, data: { sales: [] } },
      { leagueId: 911, data: { sales: [] } },
      { data: { league: { id: 911 }, sales: [] } },
      { seasonId: '2024-25', data: { sales: [] } },
      { data: { seasonId: '2024-25', sales: [] } },
      { data: {} },
      { data: { sales: null } },
      {
        data: {
          sales: [
            { player: 101, price: 100 },
            { player: null, price: 200 },
          ],
        },
      },
      { data: { sales: [{ player: 101 }] } },
    ])('rejects an invalid snapshot before any database call', async (payload) => {
      query.mockClear();

      await expect(
        syncBiwengerMarket(manager, { fetchMarketListings: async () => payload })
      ).rejects.toThrow('Invalid Biwenger market snapshot');
      expect(query).not.toHaveBeenCalled();
    });
    it('handles empty market listings', async () => {
      query.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });

      const mockFetch = vi.fn().mockResolvedValue({
        success: true,
        status: 200,
        error: null,
        leagueId: 910,
        data: { seasonId: '2025-26', sales: [] },
      });

      const result = await syncBiwengerMarket(manager, {
        fetchMarketListings: mockFetch,
      });

      expect(result.counts.listings).toBe(0);
      expect(result.counts.skipped).toBe(0);
      expect(result.status).toBe('unchanged');
      expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('SELECT'), [
        '2025-26',
        expect.any(String),
      ]);
    });

    it.each([
      { price: 200, user: { id: 1 } },
      { price: 100, user: { id: 2 } },
    ])('keeps the saved day on conflicting sales %o', async (other) => {
      query.mockClear();
      const sales = [
        { player: 101, price: 100, user: { id: 1 } },
        { player: 101, ...other },
      ];
      for (const rows of [sales, [...sales].reverse()]) {
        expect(
          await syncBiwengerMarket(manager, {
            fetchMarketListings: async () => ({ data: { sales: rows } }),
          })
        ).toMatchObject({ status: 'conflict' });
      }
      expect(query).not.toHaveBeenCalled();
    });

    it.each(['2026-07-01T02:59:59Z', '2026-11-17T03:59:59Z'])(
      'retains both days across 05:00 Madrid at %s',
      async (start) => {
        query.mockClear();
        vi.useFakeTimers({ toFake: ['Date'] });
        try {
          vi.setSystemTime(new Date(start));
          expect(
            await syncBiwengerMarket(manager, {
              fetchMarketListings: async () => {
                vi.setSystemTime(new Date(Date.parse(start) + 1000));
                return { data: { sales: [] } };
              },
            })
          ).toMatchObject({ status: 'blocked' });
          expect(query).not.toHaveBeenCalled();
        } finally {
          vi.useRealTimers();
        }
      }
    );

    it.each([null, '2'])(
      'retains the day if a repriced listing omits seller %s',
      async (seller) => {
        query.mockReset().mockResolvedValue({
          rows: [
            { player_id: 101, seller_id: '1', price: 100 },
            { player_id: 102, seller_id: seller, price: 200 },
          ],
        });
        const result = await syncBiwengerMarket(manager, {
          fetchMarketListings: async () => ({
            data: { sales: [{ player: 101, user: { id: 1 }, price: 300 }] },
          }),
        });
        expect(result.status).toBe('blocked');
        expect(query).toHaveBeenCalledTimes(1);
      }
    );
    it.each([{ private: true }, { pagination: { next: 'cursor' } }, { cycleId: 'later' }])(
      'blocks an incompatible market %o',
      async (flags) => {
        query.mockReset();
        const result = await syncBiwengerMarket(manager, {
          fetchMarketListings: async () => ({ cycleId: 'current', data: { ...flags, sales: [] } }),
        });
        expect(result.status).toBe('blocked');
        expect(query).not.toHaveBeenCalled();
      }
    );
    it.each([null, '2'])(
      'blocks a seller inconsistent with verified ownership %s',
      async (seller) => {
        query.mockReset().mockResolvedValue({ rows: [] });
        const scoped = {
          ...manager,
          context: {
            ...manager.context,
            completeOwnershipSeason: '2025-26',
            verifiedOwners: new Map([[101, '1']]),
          },
        } as unknown as SyncManager;
        const result = await syncBiwengerMarket(scoped, {
          fetchMarketListings: async () => ({
            data: { sales: [{ player: 101, user: seller ? { id: seller } : null, price: 300 }] },
          }),
        });
        expect(result.status).toBe('blocked');
        expect(query).not.toHaveBeenCalled();
      }
    );

    it('upserts new listings and folds equivalent duplicates', async () => {
      query.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });

      const mockFetch = vi.fn().mockResolvedValue({
        data: {
          sales: [
            { player: { id: 101 }, price: 2000000, user: { id: 'user-1' } },
            { player: 102, price: 1500000, user: null },
            { player: 101, value: 2000000, user: { id: 'user-1' } },
          ],
        },
      });

      const result = await syncBiwengerMarket(manager, {
        fetchMarketListings: mockFetch,
      });

      expect(result.counts.listings).toBe(2);
      expect(result.counts.skipped).toBe(0);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO market_listings'),
        expect.any(Array)
      );
    });
  });
});
