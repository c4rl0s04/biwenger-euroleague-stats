import { describe, expect, it, vi } from 'vitest';
import { run } from './index';
import { compareTournament } from './compare';
import { prepareTournament, computeTournamentStatus } from './prepare';

describe('Biwenger Tournaments Service', () => {
  describe('computeTournamentStatus', () => {
    it('returns finished when tournament explicitly specifies a winner', () => {
      expect(computeTournamentStatus({ winner: { id: 10 } })).toBe('finished');
    });

    it('returns finished when status is explicitly finished', () => {
      expect(computeTournamentStatus({ status: 'finished' })).toBe('finished');
    });

    it('respects active status even when all known matches are finished', () => {
      const data = {
        status: 'active',
        rounds: [
          {
            fixtures: [
              { status: 'finished', home: { score: 85 }, away: { score: 80 } },
              { status: 'finished', home: { score: 90 }, away: { score: 88 } },
            ],
          },
        ],
      };
      expect(computeTournamentStatus(data)).toBe('active');
    });

    it.each([
      ['active', 5, 0, 'active'],
      ['postponed', 0, 0, 'active'],
      [undefined, 5, null, 'active'],
      [undefined, null, 5, 'active'],
      [undefined, 0, 0, 'finished'],
      ['finished', 0, 0, 'finished'],
      [undefined, '5', 0, 'active'],
    ])('evaluates %s with %s and %s', (status, home, away, expected) => {
      expect(
        computeTournamentStatus({
          rounds: [{ fixtures: [{ status, home: { score: home }, away: { score: away } }] }],
        })
      ).toBe(expected);
    });

    it('requires evidence without fixtures', () => {
      expect(computeTournamentStatus({ rounds: [] })).toBe('active');
      expect(computeTournamentStatus({ status: 'active', winner: { id: 1 } })).toBe('active');
    });

    it('returns active when any match is scheduled and unscored', () => {
      const data = {
        status: 'active',
        rounds: [
          {
            fixtures: [
              { status: 'finished', home: { score: 85 }, away: { score: 80 } },
              { status: 'scheduled', home: {}, away: {} },
            ],
          },
        ],
      };
      expect(computeTournamentStatus(data)).toBe('active');
    });
  });

  describe('tournament sync orchestration', () => {
    it('throws when seasonId is missing', async () => {
      const manager: any = {
        context: { db: {} },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        log: vi.fn(),
      };
      await expect(run(manager)).rejects.toThrow(
        'Canonical sync season was not resolved before tournament ingestion.'
      );
    });

    it('returns count 0 when no tournaments are discovered in the schedule', async () => {
      const manager: any = {
        context: { db: {}, seasonId: '2025-26' },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        log: vi.fn(),
        getBiwengerCompetition: vi.fn().mockResolvedValue({
          rounds: [{ id: 1, name: 'Jornada 1' }],
        }),
      };

      const mockFetchRoundsLeague = vi.fn().mockResolvedValue({
        data: { fixtures: [{ id: 10 }] }, // no tournament metadata
      });

      const result = await run(manager, {
        fetchRoundsLeague: mockFetchRoundsLeague,
      });

      expect(result.counts.tournaments).toBe(0);
      expect(result.summary).toContain('No Biwenger tournaments were present');
    });

    it('discovers and ingests tournament with phases, fixtures, and standings', async () => {
      const mockUpsertTournament = vi.fn().mockResolvedValue(undefined);
      const mockUpsertPhase = vi.fn().mockResolvedValue(100);
      const mockUpsertFixture = vi.fn().mockResolvedValue(undefined);
      const mockUpsertStanding = vi.fn().mockResolvedValue(undefined);

      const mockMutations: any = {
        upsertTournament: mockUpsertTournament,
        upsertPhase: mockUpsertPhase,
        upsertFixture: mockUpsertFixture,
        upsertStanding: mockUpsertStanding,
      };

      const manager: any = {
        context: { db: {}, seasonId: '2025-26' },
        phase: async (_phase: string, run: () => unknown) => run(),
        countProposed: vi.fn(),
        countCommitted: vi.fn(),
        log: vi.fn(),
        getBiwengerCompetition: vi.fn().mockResolvedValue({
          rounds: [{ id: 1, name: 'Jornada 1' }],
        }),
      };

      const mockFetchRoundsLeague = vi.fn().mockResolvedValue({
        data: {
          fixtures: [
            {
              id: 501,
              tournament: { id: 77, name: 'Copa Navideña' },
            },
          ],
        },
      });

      const mockFetchTournament = vi.fn().mockResolvedValue({
        data: {
          id: 77,
          name: 'Copa Navideña',
          status: 'finished',
          winner: { id: 1 },
          rounds: [
            {
              type: 'eliminatoria',
              name: 'Final',
              fixtures: [
                {
                  id: 9001,
                  home: { id: 1, score: 95 },
                  away: { id: 2, score: 88 },
                  status: 'finished',
                },
              ],
            },
          ],
          phases: {
            eliminatoria: {
              groups: [
                {
                  name: 'Group A',
                  standings: [
                    {
                      team: { id: 1 },
                      position: 1,
                      points: 3,
                      won: 1,
                      lost: 0,
                      scored: 95,
                      against: 88,
                    },
                  ],
                },
              ],
            },
          },
        },
      });

      const result = await run(manager, {
        fetchRoundsLeague: mockFetchRoundsLeague,
        fetchTournament: mockFetchTournament,
        prepareMutations: () => mockMutations,
        readState: async () => ({ tournament: null, phases: [], fixtures: [], standings: [] }),
        leagueId: 9999,
      });

      expect(mockUpsertTournament).toHaveBeenCalledTimes(1);
      expect(mockUpsertTournament).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 77,
          name: 'Copa Navideña',
          status: 'finished',
          league_id: 9999,
        })
      );
      expect(mockUpsertPhase).toHaveBeenCalledWith(
        expect.objectContaining({
          tournament_id: 77,
          type: 'eliminatoria',
        })
      );
      expect(mockUpsertFixture).toHaveBeenCalledTimes(1);
      expect(mockUpsertStanding).toHaveBeenCalledTimes(1);
      expect(result.counts.tournaments).toBe(1);
    });
  });
});

it('collapses identical scoped fixtures and rejects cross-phase collisions', () => {
  const round = { type: 'league', fixtures: [{ id: 51 }, { id: '51' }] };
  const compare = (rounds: unknown[]) =>
    compareTournament(prepareTournament({ id: 41, name: 'Cup', rounds }, 41, 1, 1), {
      tournament: null,
      phases: [],
      fixtures: [],
      standings: [],
    });
  expect(compare([round]).fixtures).toHaveLength(1);
  expect(compare([round, { ...round, type: 'final' }]).issue).toContain('Contradictory');
});

it.each([true, [1], '0x1', '1e2', 0, -1, 2147483648].map((id) => ({ id })))(
  'rejects invalid fixture identity $id',
  ({ id }) => {
    const prepared = prepareTournament(
      { id: 41, name: 'Cup', rounds: [{ type: 'league', fixtures: [{ id }] }] },
      41,
      1,
      1
    );
    expect(
      compareTournament(prepared, { tournament: null, phases: [], fixtures: [], standings: [] })
        .fixtureConflict
    ).toBe(true);
  }
);
