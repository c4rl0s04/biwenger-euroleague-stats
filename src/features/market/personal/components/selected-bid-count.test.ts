import { afterEach, expect, it, vi } from 'vitest';
import { createSelectedBidCounter } from './selected-bid-count';

afterEach(() => {
  vi.unstubAllGlobals();
});

const listing = { playerId: 7, isOwnListing: false };
const signal = new AbortController().signal;

it('only reads selected external listings and reuses zero until refresh', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ playerId: 7, totalBids: 0 }))
    .mockResolvedValueOnce(Response.json({ playerId: 7, totalBids: 2 }));
  vi.stubGlobal('fetch', request);
  const read = createSelectedBidCounter();
  expect(await read({ ...listing, isOwnListing: true }, signal)).toBeNull();
  expect(request).not.toHaveBeenCalled();
  expect(await read(listing, signal)).toBe(0);
  expect(await read(listing, signal)).toBe(0);
  expect(request).toHaveBeenCalledExactlyOnceWith('/api/personal/bids/count?playerId=7', {
    cache: 'no-store',
    signal,
  });
  expect(await read({ ...listing }, signal)).toBe(2);
});

it('discards aborted, mismatched and failed reads and isolates sessions', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ playerId: 7, totalBids: 1 }))
    .mockResolvedValueOnce(Response.json({ playerId: 5, totalBids: 2 }))
    .mockResolvedValueOnce(Response.json({ message: 'denied' }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ playerId: 7, totalBids: 3 }))
    .mockResolvedValueOnce(Response.json({ playerId: 7, totalBids: 4 }));
  vi.stubGlobal('fetch', request);
  const read = createSelectedBidCounter();
  const controller = new AbortController();
  const pending = read(listing, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow();
  await expect(read(listing, signal)).rejects.toThrow();
  await expect(read(listing, signal)).rejects.toThrow('denied');
  expect(await read(listing, signal)).toBe(3);
  expect(await createSelectedBidCounter()(listing, signal)).toBe(4);
});
