import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createMarketCommandService,
  MarketCommandService,
} from '../server/services/market-command.service';
import type { MarketCommandRepository } from '../server/repositories/market-command.repository';
import { MarketCommandValidationError } from '../validation/market-command.schema';
import {
  BiwengerMutationError,
  BiwengerRateLimitError,
  type BiwengerRequestContext,
} from '@/features/provider/server';

const mockExecuteUserProviderCommand = vi.fn();

vi.mock('@/features/provider/server', async () => {
  const actual = await vi.importActual<any>('@/features/provider/server');
  return {
    ...actual,
    executeUserProviderCommand: (...args: any[]) => mockExecuteUserProviderCommand(...args),
  };
});

describe('Market Command Service', () => {
  let repository: MarketCommandRepository;
  let service: MarketCommandService;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = {
      clearLocalPlayerOwner: vi.fn().mockResolvedValue(undefined),
      resolveSellerScope: vi.fn().mockResolvedValue({ seasonId: '2026-27', leagueId: '910' }),
      capturePlayerOwnership: vi.fn().mockResolvedValue({
        seasonId: '2026-27',
        leagueId: '910',
        ownerId: '42',
        playerId: 888,
        version: '12',
      }),
      clearConfirmedPlayerOwner: vi.fn().mockResolvedValue(true),
    };
    service = createMarketCommandService(repository);
  });

  describe('sellPlayer', () => {
    it('executes regular sell command without calling local DB repository', async () => {
      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, operation: string, callback: any) => {
          expect(operation).toBe('market.place');
          const client = { command: vi.fn().mockResolvedValue({ status: 200 }) };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.sellPlayer('user-1', {
        playerId: 101,
        price: 3500000,
        type: 'sell',
      });

      expect(result).toEqual({
        status: 'completed',
        playerId: 101,
        mode: 'sell',
        message: 'Jugador procesado en el mercado correctamente',
      });
      expect(repository.clearLocalPlayerOwner).not.toHaveBeenCalled();
    });

    it('executes immediateSell command and clears local player owner in DB', async () => {
      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, _operation: string, callback: any) => {
          const client = { command: vi.fn().mockResolvedValue({ status: 200 }) };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.sellPlayer('user-1', {
        playerId: 202,
        price: 2000000,
        type: 'immediateSell',
      });

      expect(result).toEqual({
        status: 'completed',
        playerId: 202,
        mode: 'immediateSell',
        message: 'Jugador procesado en el mercado correctamente',
      });
      expect(repository.clearLocalPlayerOwner).toHaveBeenCalledWith(202, 'user-1');
      expect(repository.clearConfirmedPlayerOwner).not.toHaveBeenCalled();
    });

    it('catches and logs local DB failure on immediateSell without throwing', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(repository.clearLocalPlayerOwner).mockRejectedValueOnce(
        new Error('DB connection pool full')
      );

      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, _operation: string, callback: any) => {
          const client = { command: vi.fn().mockResolvedValue({ status: 200 }) };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.sellPlayer('user-1', {
        playerId: 303,
        price: 1500000,
        type: 'immediateSell',
      });

      expect(result.status).toBe('completed');
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to update player owner in DB after immediate sell'),
        expect.any(Error)
      );
      consoleErrorSpy.mockRestore();
    });

    it('throws when userId is missing', async () => {
      await expect(service.sellPlayer('', { playerId: 1, price: 100 })).rejects.toThrow(
        'User ID is required'
      );
    });

    it('throws MarketCommandValidationError on invalid input schema before provider call', async () => {
      await expect(service.sellPlayer('user-1', { playerId: -1, price: 100 })).rejects.toThrow(
        MarketCommandValidationError
      );
      expect(mockExecuteUserProviderCommand).not.toHaveBeenCalled();
    });

    it('propagates BiwengerRateLimitError intact', async () => {
      mockExecuteUserProviderCommand.mockRejectedValue(
        new BiwengerRateLimitError('/market', 30000)
      );

      await expect(service.sellPlayer('user-1', { playerId: 1, price: 100 })).rejects.toThrow(
        BiwengerRateLimitError
      );
    });
  });

  describe('sellAllSquad', () => {
    it('executes sellAllSquad command with team type', async () => {
      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, operation: string, callback: any) => {
          expect(operation).toBe('market.place-team');
          const client = { command: vi.fn().mockResolvedValue({ status: 200 }) };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.sellAllSquad('user-1', { pricePercentage: 90 });
      expect(result).toEqual({
        status: 'completed',
        message: 'Plantilla entera puesta en mercado',
      });
    });

    it('throws when userId is missing', async () => {
      await expect(service.sellAllSquad('', {})).rejects.toThrow('User ID is required');
    });
  });

  describe('withdrawPlayer', () => {
    it('executes DELETE request to withdraw player from market', async () => {
      let executedPath = '';
      let executedMethod = '';

      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, operation: string, callback: any) => {
          expect(operation).toBe('market.withdraw');
          const client = {
            command: vi.fn().mockImplementation((path, options) => {
              executedPath = path;
              executedMethod = options.method;
              return Promise.resolve({ status: 200 });
            }),
          };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.withdrawPlayer('user-1', { playerId: 404 });
      expect(result).toEqual({
        status: 'completed',
        playerId: 404,
        message: 'Jugador retirado del mercado correctamente',
      });
      expect(executedPath).toBe('/market?player=404');
      expect(executedMethod).toBe('DELETE');
    });
  });

  describe('acceptOffer', () => {
    const query = vi.fn();
    const command = vi.fn();
    const pendingOffer = { id: 555, requestedPlayers: [888], status: 'waiting', to: { id: '42' } };
    const account = { id: 42, players: [{ id: 888 }], offers: [pendingOffer, null] };
    beforeEach(() => {
      query.mockReset().mockResolvedValueOnce({ data: account });
      command.mockReset().mockResolvedValue({ raw: { status: 200 } });
      mockExecuteUserProviderCommand.mockImplementation(async (actor, operation, run) => {
        expect(actor).toBe('42');
        expect(operation).toBe('offer.accept');
        return run(
          {
            query: (path: string, ...args: unknown[]) =>
              path === '/account'
                ? Promise.resolve({
                    status: 200,
                    data: { leagues: [{ id: 910, user: { id: 42 } }] },
                  })
                : query(path, ...args),
            command,
          },
          { userId: actor, token: 'synthetic' }
        );
      });
    });

    it('checks a delayed departure once without recapturing ownership', async () => {
      query
        .mockResolvedValueOnce({ data: account })
        .mockResolvedValueOnce({ data: { id: 42, players: [] } });
      await expect(service.acceptOffer('42', { offerId: 555 })).resolves.toMatchObject({
        ownership: 'departed',
        persistence: 'updated',
        history: 'pending',
      });
      expect(command).toHaveBeenCalledOnce();
      expect(repository.capturePlayerOwnership).toHaveBeenCalledOnce();
      expect(repository.clearConfirmedPlayerOwner).toHaveBeenCalledOnce();
    });

    it('keeps persistence pending after a failed guarded clear', async () => {
      query.mockResolvedValueOnce({ data: { id: 42, players: [] } });
      vi.mocked(repository.clearConfirmedPlayerOwner).mockRejectedValueOnce(new Error('read only'));
      await expect(service.acceptOffer('42', { offerId: 555 })).resolves.toMatchObject({
        ownership: 'departed',
        persistence: 'pending',
        history: 'pending',
      });
      expect(command).toHaveBeenCalledOnce();
      expect(repository.clearConfirmedPlayerOwner).toHaveBeenCalledOnce();
    });

    it('derives the player from the live offer and clears only confirmed seller ownership', async () => {
      query.mockResolvedValueOnce({ data: { id: 42, players: [] } });
      await expect(service.acceptOffer('42', { offerId: 555 })).resolves.toMatchObject({
        status: 'completed',
        offerId: 555,
        playerId: 888,
        ownership: 'departed',
        persistence: 'updated',
        history: 'pending',
      });
      expect(command).toHaveBeenCalledExactlyOnceWith('/offers/555', {
        method: 'PUT',
        body: { status: 'accepted' },
        context: expect.objectContaining({ userId: '42', leagueId: '910' }),
        delayMs: 0,
        requireJson: true,
      });
      expect(query).toHaveBeenLastCalledWith('/user?fields=id,players(id)', {
        cache: 'no-store',
        context: expect.objectContaining({ userId: '42', leagueId: '910' }),
        retries: 0,
        delayMs: 0,
      });
      expect(repository.clearConfirmedPlayerOwner).toHaveBeenCalledExactlyOnceWith(888, '42', {
        seasonId: '2026-27',
        version: '12',
        leagueId: '910',
      });
    });

    it('refuses missing private credentials even when defaults exist', async () => {
      mockExecuteUserProviderCommand.mockImplementationOnce(async (_actor, _op, run) =>
        run({ command, query }, { userId: '42' })
      );
      await expect(service.acceptOffer('42', { offerId: 555 })).rejects.toBeInstanceOf(
        MarketCommandValidationError
      );
      expect(query).not.toHaveBeenCalled();
      expect(command).not.toHaveBeenCalled();
    });

    it('blocks a different account even if its own offer matches', async () => {
      query.mockReset().mockResolvedValueOnce({
        data: { ...account, id: 43, offers: [{ ...pendingOffer, to: { id: 43 } }] },
      });
      await expect(service.acceptOffer('42', { offerId: 555 })).rejects.toBeInstanceOf(
        MarketCommandValidationError
      );
      expect(command).not.toHaveBeenCalled();
    });

    it('stops before sending on a failed season check', async () => {
      vi.mocked(repository.capturePlayerOwnership).mockRejectedValueOnce(new Error('frozen'));
      await expect(service.acceptOffer('42', { offerId: 555 })).rejects.toThrow();
      expect(command).not.toHaveBeenCalled();
    });

    it.each([{ success: false, status: 200 }, { success: true, raw: 'invalid' }, {}])(
      'rejects an ambiguous acknowledgment %j',
      async (raw) => {
        command.mockResolvedValueOnce({ raw });
        await expect(service.acceptOffer('42', { offerId: 555 })).rejects.toBeInstanceOf(
          BiwengerMutationError
        );
        expect(command).toHaveBeenCalledOnce();
        expect(repository.clearConfirmedPlayerOwner).not.toHaveBeenCalled();
      }
    );

    it('keeps a changed row even when departure was confirmed', async () => {
      query.mockResolvedValueOnce({ data: { id: 42, players: [] } });
      vi.mocked(repository.clearConfirmedPlayerOwner).mockResolvedValueOnce(false);
      await expect(service.acceptOffer('42', { offerId: 555 })).resolves.toMatchObject({
        ownership: 'departed',
        persistence: 'pending',
        history: 'pending',
      });
      expect(command).toHaveBeenCalledOnce();
    });

    it('does not trust another account after acceptance', async () => {
      query.mockResolvedValueOnce({ data: { id: 43, players: [] } });
      await expect(service.acceptOffer('42', { offerId: 555 })).resolves.toMatchObject({
        ownership: 'pending',
        persistence: 'pending',
      });
      expect(repository.clearConfirmedPlayerOwner).not.toHaveBeenCalled();
      expect(command).toHaveBeenCalledOnce();
    });

    it('rejects a browser player ID that does not match the current offer', async () => {
      await expect(
        service.acceptOffer('42', { offerId: 555, playerId: 999 })
      ).rejects.toBeInstanceOf(MarketCommandValidationError);
      expect(command).not.toHaveBeenCalled();
      expect(repository.clearConfirmedPlayerOwner).not.toHaveBeenCalled();
    });

    it.each([
      ['missing status', { status: undefined }],
      ['closed offer', { status: 'accepted' }],
      ['wrong recipient', { to: { id: 43 } }],
      ['missing recipient', { to: null }],
      ['multiple players', { requestedPlayers: [888, 889] }],
    ])('does not send an acceptance for %s', async (_label, fields) => {
      query.mockReset().mockResolvedValueOnce({
        data: { ...account, offers: [{ ...pendingOffer, ...fields }] },
      });
      await expect(service.acceptOffer('42', { offerId: 555 })).rejects.toBeInstanceOf(
        MarketCommandValidationError
      );
      expect(command).not.toHaveBeenCalled();
    });

    it.each(['still-owned', 'failed-read', 'incomplete-read'])(
      'preserves the last known owner on %s and does not send the command again',
      async (scenario) => {
        if (scenario === 'failed-read') query.mockRejectedValueOnce(new Error('read timeout'));
        else
          query.mockResolvedValueOnce({
            data: scenario === 'still-owned' ? { id: 42, players: [{ id: 888 }] } : {},
          });
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
          await expect(
            service.acceptOffer('42', { offerId: 555, playerId: 888 })
          ).resolves.toMatchObject({
            status: 'completed',
            ownership: 'pending',
          });
          expect(command).toHaveBeenCalledOnce();
          expect(repository.clearConfirmedPlayerOwner).not.toHaveBeenCalled();
        } finally {
          log.mockRestore();
        }
      }
    );
  });

  describe('rejectOffer', () => {
    it('rejects offer via PUT request with status rejected', async () => {
      let requestBody: any;

      mockExecuteUserProviderCommand.mockImplementation(
        async (_userId: string, operation: string, callback: any) => {
          expect(operation).toBe('offer.reject');
          const client = {
            command: vi.fn().mockImplementation((_path, options) => {
              requestBody = options.body;
              return Promise.resolve({ status: 200 });
            }),
          };
          const context: BiwengerRequestContext = {
            userId: 'user-1',
          };
          return callback(client, context);
        }
      );

      const result = await service.rejectOffer('user-1', { offerId: 666 });
      expect(result).toEqual({
        status: 'completed',
        offerId: 666,
        message: 'Oferta rechazada correctamente',
      });
      expect(requestBody).toEqual({ status: 'rejected' });
    });
  });
});
