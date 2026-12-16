import { expect, it, vi } from 'vitest';
import { createBiwengerProviderClient } from '../client';
import {
  classifyAcceptance,
  parseScheduledSquad,
  readSellerSquad,
  squadEndpoint,
  acceptSellerOffer,
} from '../seller-resources';

it('keeps private and scheduled identities separate when requests interleave', async () => {
  const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
    const headers = new Headers(init?.headers);
    const id = headers.get('X-User');
    await Promise.resolve();
    return Response.json({ data: { id, players: [{ id: '888' }], offers: ['private'] } });
  });
  const client = createBiwengerProviderClient({
    fetchFn,
    defaultUserId: '30',
    defaultToken: 'scheduled',
    defaultLeagueId: '3',
  });
  const read = (userId: string, leagueId: string) =>
    readSellerSquad(client, {
      token: 'private-' + userId,
      userId,
      leagueId,
      deadlineAt: Date.now() + 10000,
    });
  vi.spyOn(client, 'ensureApiVersion').mockResolvedValue('1');
  const [a, b, raw] = await Promise.all([
    read('10', '1'),
    read('20', '2'),
    client.query<unknown>(squadEndpoint('30')),
  ]);
  expect(a).toEqual([{ id: 888 }]);
  expect(b).toEqual(a);
  expect(parseScheduledSquad(raw).data).toEqual({ data: { id: 30, players: a } });
  expect(
    fetchFn.mock.calls.map(([, init]) => {
      const h = new Headers(init?.headers);
      return [h.get('X-User'), h.get('X-League'), h.get('Authorization'), init?.cache];
    })
  ).toEqual(
    expect.arrayContaining([
      ['10', '1', 'Bearer private-10', 'no-store'],
      ['20', '2', 'Bearer private-20', 'no-store'],
      ['30', '3', 'Bearer scheduled', undefined],
    ])
  );
});

it.each([
  { data: {} },
  { success: false, data: { players: [] } },
  { data: { players: [{ id: true }] } },
  { data: { players: [{ id: '2147483648' }] } },
])('rejects invalid squad evidence %j', (raw) => {
  expect(parseScheduledSquad(raw).success).toBe(false);
});

it.each([
  [{ status: 200 }, 'acknowledged'],
  [{ success: true }, 'acknowledged'],
  [{ success: false, status: 200 }, 'rejected'],
  [{ success: true, status: 409 }, 'rejected'],
  [{ success: true, error: 'denied' }, 'rejected'],
  [{ success: true, raw: 'text' }, 'unknown'],
  [undefined, 'unknown'],
  [{}, 'unknown'],
] as const)('classifies %j as %s', (payload, expected) =>
  expect(classifyAcceptance(payload)).toBe(expected)
);

it('does not dispatch when the budget expires during version discovery', async () => {
  const fetchFn = vi.fn<typeof fetch>();
  const client = createBiwengerProviderClient({ fetchFn });
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    vi.spyOn(client, 'ensureApiVersion').mockImplementation(async () => {
      clock.mockReturnValue(now + 20000);
      return '1';
    });
    expect(
      await acceptSellerOffer(
        client,
        { userId: '42', token: 'fixture', leagueId: '910', deadlineAt: now + 15000 },
        555
      )
    ).toBe('unknown');
    expect(fetchFn).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
  }
});
