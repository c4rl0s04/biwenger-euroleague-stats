import { it, expect } from 'vitest';
import { snapshotCoverage, readScheduledSnapshot } from './snapshot-coverage';

const request = {
  resource: 'market' as const,
  marketDate: '2026-07-01',
  leagueId: '910',
  seasonId: '2026-27',
};
it('does not trust assertions of completeness in the response', async () => {
  const observation = await readScheduledSnapshot(
    async () => ({ complete: true, verifiedScope: request, data: { sales: [] } }),
    request
  );
  expect(snapshotCoverage(observation, request)).toBe('unknown');
});
it.each([
  { partial: true },
  { restricted: true },
  { hidden: true },
  { pagination: { hasMore: true } },
  { nextCursor: 'abc' },

  { private: true },
  { complete: false },
  { next: 'cursor' },
  { hasMore: true },
  { marketDate: '2026-06-30' },
])('rejects incompatible evidence %o', (signals) => {
  for (const payload of [{ ...signals, data: {} }, { data: signals }]) {
    expect(snapshotCoverage({ payload, verifiedScope: request }, request)).toBe('incompatible');
  }
});
it.each([
  { leagueId: '911' },
  { seasonId: '2025-26' },
  { marketDate: '2026-06-30' },
  { resource: 'standings' as const },
])('requires exact scope %o', (other) => {
  expect(
    snapshotCoverage({ payload: { data: {} }, verifiedScope: { ...request, ...other } }, request)
  ).toBe('incompatible');
});

it('rejects contradictory cycle identifiers', () => {
  expect(snapshotCoverage({ payload: { cycleId: 'old', data: { cycleId: 'new' } } }, request)).toBe(
    'incompatible'
  );
});
