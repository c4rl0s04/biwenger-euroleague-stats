import { expect, it, vi } from 'vitest';
import { sameBaseline } from '../policy';
import { compareOwnership, publishDeparture } from '../../server';

const baseline = {
  seasonId: 'S',
  season: { status: 'active', source_league_id: 'L', is_sync_enabled: true, version: '1' },
  users: [
    { id: 'a', version: '2' },
    { id: 'b', version: '3' },
  ],
  players: [
    { player_id: 1, owner_id: 'a', version: '4' },
    { player_id: 2, owner_id: null, version: '5' },
  ],
};
const squads = [
  { userId: 'a', playerIds: [1] },
  { userId: 'b', playerIds: [] },
];

it('distinguishes an empty roster from an omitted or duplicated member', () => {
  expect(compareOwnership(baseline, squads.slice(0, 1))).toBeNull();
  expect(compareOwnership(baseline, [squads[0], squads[0]])).toBeNull();
  expect(compareOwnership(baseline, squads)?.affected).toEqual([]);
});

it('reports changed keys only, including removals and newly assigned free players', () => {
  expect(
    compareOwnership(baseline, [
      { userId: 'b', playerIds: [2] },
      { userId: 'a', playerIds: [] },
    ])?.affected
  ).toEqual([1, 2]);
  expect(compareOwnership({ ...baseline, seasonId: '' }, squads)).toBeNull();
});

it('rejects a version change even when assignments match', () => {
  expect(
    sameBaseline(baseline, {
      ...baseline,
      players: [baseline.players[0], { ...baseline.players[1], version: '6' }],
    })
  ).toBe(false);
});

it('cannot clear a seller on incomplete evidence or a changed season', async () => {
  const clear = vi.fn().mockResolvedValue(true);
  const input = {
    playerId: 1,
    ownerId: 'a',
    scope: { seasonId: 'S', leagueId: 'L' },
    snapshot: { seasonId: 'S', leagueId: 'L', playerId: 1, ownerId: 'a', version: '4' },
    acknowledged: true,
    departed: true,
  };
  expect((await publishDeparture({ ...input, acknowledged: false }, clear)).status).toBe(
    'insufficient'
  );
  expect((await publishDeparture({ ...input, departed: false }, clear)).status).toBe(
    'insufficient'
  );
  expect(
    (await publishDeparture({ ...input, snapshot: { ...input.snapshot, seasonId: 'T' } }, clear))
      .status
  ).toBe('conflict');
  for (const changed of [
    { playerId: 2 },
    { ownerId: 'b' },
    { scope: { seasonId: 'S', leagueId: 'other' } },
  ]) {
    expect((await publishDeparture({ ...input, ...changed }, clear)).status).toBe('conflict');
  }
  expect(clear).not.toHaveBeenCalled();
  expect(await publishDeparture(input, clear)).toEqual({ status: 'applied', affected: [1] });
});
