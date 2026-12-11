import { parseBiwengerRoundGames } from '@/features/provider/server';
import { describe, expect, it, vi } from 'vitest';
import { syncFantasyPoints } from './service';

describe('Biwenger Fantasy Points Service', () => {
  it('throws when seasonId is missing', async () => {
    const manager: any = {
      context: { db: {} },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };
    await expect(syncFantasyPoints(manager, { id: 1, dbId: 1, name: 'Jornada 1' })).rejects.toThrow(
      'The writable season was not resolved.'
    );
  });

  it('iterates games and home/away reports to update player fantasy points', async () => {
    const mockUpdateFantasyPoints = vi.fn().mockResolvedValue(undefined);
    const mockMutations: any = {
      updateFantasyPoints: mockUpdateFantasyPoints,
    };

    const manager: any = {
      context: { db: {}, seasonId: '2025-26' },
      phase: async (_phase: string, run: () => unknown) => run(),
      countProposed: vi.fn(),
      countCommitted: vi.fn(),
      log: vi.fn(),
    };

    const mockFetchRoundGames = vi.fn().mockResolvedValue(
      parseBiwengerRoundGames({
        data: {
          games: [
            {
              home: {
                reports: {
                  1: { player: { id: 101 }, points: 15 },
                },
              },
              away: {
                reports: {
                  1: { player: { id: 201 }, points: 22 },
                  2: { player: { id: 202 }, points: -2 },
                },
              },
            },
          ],
        },
      })
    );

    const updated = await syncFantasyPoints(
      manager,
      { id: 1, dbId: 1, name: 'Jornada 1' },
      {
        fetchRoundGames: mockFetchRoundGames,
        readStored: async () => new Map(),
        prepareMutations: () => mockMutations,
      }
    );

    expect(updated).toMatchObject({ reports: 3, playerScores: 3, missingScores: 0 });
    expect(mockUpdateFantasyPoints).toHaveBeenCalledTimes(3);
    expect(mockUpdateFantasyPoints).toHaveBeenCalledWith({
      playerId: 101,
      roundId: 1,
      fantasyPoints: 15,
    });
    expect(mockUpdateFantasyPoints).toHaveBeenCalledWith({
      playerId: 201,
      roundId: 1,
      fantasyPoints: 22,
    });
    expect(mockUpdateFantasyPoints).toHaveBeenCalledWith({
      playerId: 202,
      roundId: 1,
      fantasyPoints: -2,
    });
  });
});
