import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { POST } from '../offers/accept/route';

const { transport, clear, scope } = vi.hoisted(() => ({
  transport: vi.fn<typeof fetch>(),
  clear: vi.fn(),
  scope: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: '42' } }) }));
vi.mock('@/lib/credentials/server', () => ({
  biwengerCredentials: {
    withCredential: async (_id: string, _op: string, run: (token: string) => Promise<unknown>) =>
      run('fixture'),
  },
}));
vi.mock('@/features/provider/server/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/features/provider/server/client')>();
  return {
    ...original,
    biwengerProviderClient: original.createBiwengerProviderClient({
      fetchFn: transport,
      baseUrl: 'https://fixture.invalid',
      defaultLeagueId: '999',
    }),
  };
});
vi.mock('@/features/market/commands/server/repositories/market-command.repository', () => ({
  marketCommandRepository: {
    resolveSellerScope: scope,
    capturePlayerOwnership: async () => ({
      seasonId: 'S',
      leagueId: '910',
      ownerId: '42',
      playerId: 888,
      version: '12',
    }),
    clearConfirmedPlayerOwner: clear,
  },
}));

const submit = () =>
  POST(
    new Request('https://fixture.invalid/api/market/offers/accept', {
      method: 'POST',
      body: JSON.stringify({ offerId: 555, playerId: 888 }),
    })
  );
const writes = () => transport.mock.calls.filter(([, init]) => init?.method === 'PUT');
let reply: () => Response;
let memberships: unknown[];
beforeEach(() => {
  clear.mockReset().mockResolvedValue(true);
  scope.mockReset().mockResolvedValue({ seasonId: 'S', leagueId: '910' });
  memberships = [{ id: 910, user: { id: 42 } }];
  reply = () => Response.json({ success: true });
  transport.mockReset().mockImplementation(async (url, init) => {
    if (init?.method === 'PUT') return reply();
    if (String(url).includes('/account'))
      return Response.json({ status: 200, data: { version: '1', leagues: memberships } });
    if (String(url).includes('offers'))
      return Response.json({
        data: {
          id: 42,
          players: [{ id: 888 }],
          offers: [{ id: 555, to: { id: 42 }, requestedPlayers: [888], status: 'waiting' }],
        },
      });
    return Response.json({ data: { id: 42, players: [] } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
it('pins all calls to the season league and returns private confirmation', async () => {
  const response = await submit();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(await response.json()).toMatchObject({
    data: { ownership: 'departed', persistence: 'updated', history: 'pending' },
  });
  expect(writes()).toHaveLength(1);
  for (const [, init] of transport.mock.calls) {
    expect(init?.headers).toMatchObject({
      'X-League': '910',
      'X-User': '42',
      Authorization: 'Bearer fixture',
    });
    expect(init?.signal).toBeDefined();
    if (init?.method === 'GET') expect(init.cache).toBe('no-store');
  }
});
it.each(['empty', 'malformed', 'negative', 'rate-limit', 'lost'])(
  'never retries or clears on %s',
  async (kind) => {
    reply = () => {
      if (kind === 'lost') throw new Error('dropped');
      if (kind === 'rate-limit') return new Response(null, { status: 429 });
      if (kind === 'negative') return Response.json({ success: false, status: 200 });
      return new Response(kind === 'empty' ? null : 'broken');
    };
    expect((await submit()).status).toBe(500);
    expect(writes()).toHaveLength(1);
    expect(clear).not.toHaveBeenCalled();
  }
);
it('blocks duplicate membership before dispatch', async () => {
  memberships.push(memberships[0]);
  expect((await submit()).status).toBe(400);
  expect(writes()).toHaveLength(0);
});
it('stops if preflight exhausts the budget', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const read = transport.getMockImplementation()!;
  transport.mockImplementationOnce(async (...args) => {
    vi.setSystemTime(Date.now() + 60000);
    return read(...args);
  });
  expect((await submit()).ok).toBe(false);
  expect(writes()).toHaveLength(0);
});

it('ignores a positive membership inside a failed account response', async () => {
  transport.mockResolvedValueOnce(
    Response.json({ success: false, status: 200, data: { leagues: memberships } })
  );
  expect((await submit()).status).toBe(400);
  expect(writes()).toHaveLength(0);
});

it('does not send for an unrelated source league', async () => {
  scope.mockResolvedValueOnce({ seasonId: 'S', leagueId: '999' });
  expect((await submit()).status).toBe(400);
  expect(writes()).toHaveLength(0);
});

it('reserves the final five seconds for a fresh squad read', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const start = Date.now();
  const deadlines = vi.spyOn(AbortSignal, 'timeout');
  reply = () => {
    vi.setSystemTime(start + 15000);
    return Response.json({ status: 200 });
  };
  expect((await submit()).status).toBe(200);
  expect(deadlines).toHaveBeenLastCalledWith(5000);
  expect(writes()).toHaveLength(1);
});

it('recovers a lost reply only from the accepted offer in a fresh private account read', async () => {
  reply = () => {
    transport.mockImplementation(async (url) =>
      String(url).includes('/account')
        ? Response.json({ status: 200, data: { leagues: memberships } })
        : Response.json({
            data: {
              id: 42,
              players: [],
              offers: [{ id: 555, to: { id: 42 }, requestedPlayers: [888], status: 'accepted' }],
            },
          })
    );
    throw new Error('dropped');
  };
  const response = await submit();
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    data: {
      offerId: 555,
      playerId: 888,
      ownership: 'departed',
      persistence: 'updated',
      history: 'pending',
    },
  });
  expect(writes()).toHaveLength(1);
  expect(clear).toHaveBeenCalledOnce();
  expect(transport.mock.calls.at(-1)?.[1]).toMatchObject({ method: 'GET', cache: 'no-store' });
});

it.each([
  'absent',
  'recipient',
  'player',
  'unrelated',
  'duplicate',
  'wrong account',
  'league',
  'season',
  'late',
  'incomplete',
])('keeps lost delivery uncertain on %s', async (kind) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  reply = () => {
    if (kind === 'season') scope.mockResolvedValue({ seasonId: 'changed', leagueId: '910' });
    if (kind === 'league') memberships = [];
    const offer = {
      id: kind === 'unrelated' ? 556 : 555,
      to: { id: kind === 'recipient' ? 43 : 42 },
      requestedPlayers: [kind === 'player' ? 999 : 888],
      status: 'accepted',
    };
    transport.mockImplementation(async (url) => {
      if (String(url).includes('/account'))
        return Response.json({ status: 200, data: { leagues: memberships } });
      if (kind === 'late') vi.setSystemTime(Date.now() + 30000);
      return Response.json({
        data: {
          id: kind === 'wrong account' ? 43 : 42,
          players: kind === 'incomplete' ? undefined : [],
          offers: kind === 'absent' ? [] : kind === 'duplicate' ? [offer, offer] : [offer],
        },
      });
    });
    throw new Error('dropped');
  };
  const response = await submit();
  expect(response.status).toBe(500);
  expect(response.headers.get('cache-control')).toContain('no-store');
  expect(writes()).toHaveLength(1);
  expect(clear).not.toHaveBeenCalled();
});
