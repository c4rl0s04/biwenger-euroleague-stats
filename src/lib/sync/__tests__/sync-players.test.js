import { readBiwengerRoundGames } from '@/features/provider/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { run } from '../modules/biwenger-catalog/index';
import * as client from '../../api/biwenger-client.js';

// Mock biwenger-client
vi.mock('../../api/biwenger-client.js', () => ({
  biwengerFetch: vi.fn(),
  fetchAllPlayers: vi.fn(),
  fetchPlayerDetails: vi.fn(),
}));

// Mock config
vi.mock('../../config.js', () => ({
  CONFIG: {
    POSITIONS: { 1: 'Base' },
  },
}));

vi.mock('@/features/provider/server', () => ({ readBiwengerRoundGames: vi.fn() }));

describe('syncPlayers', () => {
  let db;
  let prepareMock;
  let runMock;
  let getMock;
  let transactionMock;

  beforeEach(() => {
    vi.clearAllMocks();
    readBiwengerRoundGames.mockResolvedValue([
      { id: 1, date: Date.parse('2026-09-30T18:00:00Z') / 1000 },
    ]);

    db = {
      query: vi.fn(async (sql, params) => {
        const queryText = (typeof sql === 'string' ? sql : sql?.text || '').toLowerCase();
        // Mock existing players query
        if (queryText.includes('players') && !queryText.includes('player_seasons')) {
          return { rows: [] };
        }
        // Mock last price date check
        if (queryText.includes('market_values')) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 1 };
      }),
      connect: async () => ({
        query: db.query,
        release: vi.fn(),
      }),
    };
  });

  const manager = (competition) => ({
    context: { db, seasonId: '2026-27' },
    setBiwengerCompetition: () => ({
      raw: competition,
      players: competition.data.data.players,
      teams: competition.data.data.teams,
      rounds: competition.data.rounds || [],
    }),
    phase: async (_phase, run) => run(),
    countCommitted: vi.fn(),
    log: vi.fn(),
    error: vi.fn(),
  });

  it('should sync players correctly', async () => {
    const mockCompetition = {
      data: {
        rounds: [{ id: 1, name: 'Jornada 1' }],
        data: {
          players: {
            101: {
              name: 'Campazzo',
              teamID: 5,
              position: 1,
              points: 150,
              price: 1000000,
            },
          },
          teams: {
            5: { name: 'Real Madrid' },
          },
        },
      },
    };

    const mockPlayerDetails = {
      data: {
        birthday: 19910223,
        height: 179,
        weight: 79,
        prices: [[251225, 1000000]], // Dec 25, 2025
      },
    };

    client.fetchAllPlayers.mockResolvedValue(mockCompetition);
    client.fetchPlayerDetails.mockResolvedValue(mockPlayerDetails);

    await run(manager(mockCompetition));

    // Verify DB prepare was called (we don't check exact count as it depends on prepared statements bundle)
    // Verify DB query was called
    expect(db.query).toHaveBeenCalled();

    // New-season sync only updates global identity fields in players (id, name, img).
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO players'), [
      101,
      'Campazzo',
      null,
    ]);

    // Mutable team, points, and price belong to the configured player_seasons row.
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO player_seasons'),
      expect.arrayContaining(['2026-27', 101, 5, 150, 1000000])
    );
  });

  it('treats incoming 0 points as authoritative rather than falling back to previous stats', async () => {
    const mockCompetition = {
      data: {
        rounds: [{ id: 1, name: 'Jornada 1' }],
        data: {
          players: {
            101: {
              name: 'Campazzo',
              teamID: 5,
              position: 1,
              points: 0,
              pointsHome: 0,
              pointsAway: 0,
              price: 1000000,
            },
          },
          teams: {
            5: { name: 'Real Madrid' },
          },
        },
      },
    };

    db.query.mockImplementation(async (sql, params) => {
      const queryText = (typeof sql === 'string' ? sql : sql?.text || '').toLowerCase();
      const queryParams = params || sql?.values;
      if (
        queryText.includes('from "player_seasons"') ||
        queryText.includes('from player_seasons')
      ) {
        expect(queryParams).toEqual(['2026-27']);
        return {
          rows: [{ id: 101, player_id: 101, puntos: 7, points_home: 4, points_away: 3 }],
          rowCount: 1,
        };
      }
      if (queryText.includes('players')) {
        return { rows: [{ id: 101 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });

    client.fetchAllPlayers.mockResolvedValue(mockCompetition);

    await run(manager(mockCompetition));

    const playerSeasonUpsert = db.query.mock.calls.find(
      ([sql, params]) => sql.includes('INSERT INTO player_seasons') && params?.[0] === '2026-27'
    );

    expect(playerSeasonUpsert?.[1]).toEqual(
      expect.arrayContaining(['2026-27', 101, 5, 0, 0, 0, 0, 0, 0])
    );
    expect(client.fetchPlayerDetails).not.toHaveBeenCalled();
  });
});
