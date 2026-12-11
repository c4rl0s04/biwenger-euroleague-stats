import { readBiwengerRoundGames } from '@/features/provider/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncBiwengerMatches as syncMatches } from '../modules/match-linking/service';

vi.mock('@/features/provider/server', () => ({ readBiwengerRoundGames: vi.fn() }));

describe('syncMatches', () => {
  let db;

  beforeEach(() => {
    vi.clearAllMocks();

    db = {
      query: vi.fn(async (sql) => {
        if (sql.includes('official_team_mappings')) {
          return {
            rows: [
              { team_id: 10, provider_team_code: 'MAD' },
              { team_id: 20, provider_team_code: 'BAR' },
            ],
          };
        }
        return { rows: [], rowCount: 1 };
      }),
      connect: async () => ({
        query: db.query,
        release: vi.fn(),
      }),
    };
  });

  const manager = () => ({
    context: {
      db,
      seasonId: '2026-27',
      officialSchedule: [
        {
          gameCode: 1,
          roundNumber: 1,
          scheduledAt: new Date('2026-09-30T18:30:00Z'),
          isPlayed: false,
          homeTeamCode: 'MAD',
          awayTeamCode: 'BAR',
        },
      ],
    },
    resolveRoundId: (round) => round.dbId || round.id,
    phase: async (_phase, run) => run(),
    countProposed: vi.fn(),
    countCommitted: vi.fn(),
    warn: vi.fn(),
    log: vi.fn(),
  });

  it('should sync matches correctly when data is returned', async () => {
    const mockGamesData = {
      data: {
        games: [
          {
            id: 1,
            home: { id: 10, name: 'Real Madrid', score: 85 },
            away: { id: 20, name: 'Barcelona', score: 80 },
            status: 'finished',
            date: 1700000000,
          },
        ],
      },
    };

    readBiwengerRoundGames.mockResolvedValue(mockGamesData.data.games);

    const round = { id: 4746, name: 'Jornada 1', dbId: 4746 };
    await syncMatches(manager(), round);

    // Verify fetchRoundGames was called
    expect(readBiwengerRoundGames).toHaveBeenCalledWith(4746);

    // The linked schedule supplies the date and leaves sporting scores empty.
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO matches'),
      expect.arrayContaining(['2026-27', 4746, 'Jornada 1', 10, 20, 'scheduled'])
    );
    const insert = db.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO matches'));
    expect(insert[1].slice(7, 21)).toEqual(Array(14).fill(null));
  });

  it('fails fast when Biwenger cannot return the round games', async () => {
    readBiwengerRoundGames.mockRejectedValue(new Error('API Error'));

    const round = { id: 4746, name: 'Jornada 1' };
    await expect(syncMatches(manager(), round)).rejects.toThrow(
      'Could not load fantasy and official match inputs'
    );

    expect(db.query).not.toHaveBeenCalledWith(expect.stringContaining('INSERT INTO matches'));
  });
});
