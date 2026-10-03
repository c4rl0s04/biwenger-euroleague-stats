import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPurchaseOffer, checkSubmission, inspectMarket } from './biwenger-bid-probe.mjs';

const marketResponse = {
  status: 200,
  data: {
    status: { maximumBid: 2_000_000 },
    sales: [{ player: { id: 39771 }, price: 1_000_000, until: 2_000_000_000 }],
    offers: [],
  },
};

test('extracts one listing and creates the observed purchase payload', () => {
  const market = inspectMarket(marketResponse, 39771);
  assert.equal(market.listing.price, 1_000_000);
  assert.deepEqual(buildPurchaseOffer(39771, 1_360_000), {
    to: null,
    type: 'purchase',
    amount: 1_360_000,
    requestedPlayers: [39771],
  });
  assert.doesNotThrow(() => checkSubmission(market, 39771, 1_360_000, 1_900_000_000));
});

test('refuses another POST when a waiting offer already exists', () => {
  const market = inspectMarket({
    ...marketResponse,
    data: {
      ...marketResponse.data,
      offers: [{ requestedPlayers: [39771], status: 'waiting' }],
    },
  }, 39771);
  assert.throws(() => checkSubmission(market, 39771, 1_360_000, 1_900_000_000), /already has/);
});

test('refuses an expired listing and invalid amounts', () => {
  const market = inspectMarket(marketResponse, 39771);
  assert.throws(() => checkSubmission(market, 39771, 1_360_000, 2_000_000_000), /closes/);
  assert.throws(() => checkSubmission(market, 39771, 999_999, 1_900_000_000), /below/);
  assert.throws(() => checkSubmission(market, 39771, 2_000_001, 1_900_000_000), /exceeds/);
});
