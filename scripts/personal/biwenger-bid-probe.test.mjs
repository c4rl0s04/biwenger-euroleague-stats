import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMarketChoices,
  groupMarketChoices,
  buildPurchaseOffer,
  checkSubmission,
  inspectMarket,
  parseBidAmount,
  parseMarketSelection,
  resolveApiVersion,
} from './biwenger-bid-probe.mjs';
import { decideRule, ruleKey, validateRule } from './bid-rules.mjs';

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
  const market = inspectMarket(
    {
      ...marketResponse,
      data: {
        ...marketResponse.data,
        offers: [{ requestedPlayers: [39771], status: 'waiting' }],
      },
    },
    39771
  );
  assert.throws(() => checkSubmission(market, 39771, 1_360_000, 1_900_000_000), /already has/);
});

test('refuses an expired listing and invalid amounts', () => {
  const market = inspectMarket(marketResponse, 39771);
  assert.throws(() => checkSubmission(market, 39771, 1_360_000, 2_000_000_000), /closes/);
  assert.throws(() => checkSubmission(market, 39771, 999_999, 1_900_000_000), /below/);
  assert.throws(() => checkSubmission(market, 39771, 2_000_001, 1_900_000_000), /exceeds/);
});

test('lists named players and distinguishes sent offers from incoming offers', () => {
  const response = {
    ...marketResponse,
    data: {
      ...marketResponse.data,
      sales: [
        { player: { id: 2 }, price: 1_500_000, until: 2_000_000_000, user: { id: 22 } },
        { player: { id: 1 }, price: 1_000_000, until: 2_000_000_000, user: null },
      ],
      offers: [
        { requestedPlayers: [2], status: 'waiting', from: { id: 11 }, to: { id: 22 } },
        { requestedPlayers: [1], status: 'waiting', from: null, to: { id: 11 } },
      ],
    },
  };
  const catalogue = { data: { players: { 1: { name: 'Álex' }, 2: { name: 'Zoran' } } } };
  const choices = buildMarketChoices(response, catalogue, 11);
  assert.deepEqual(
    choices.map(({ name, hasOwnOffer }) => [name, hasOwnOffer]),
    [
      ['Álex', false],
      ['Zoran', true],
    ]
  );
  assert.equal(inspectMarket(response, 1, 11).ownOffers.length, 0);
  assert.equal(inspectMarket(response, 2, 11).ownOffers.length, 1);
  assert.deepEqual(buildPurchaseOffer(2, 1_600_000, 22), {
    to: 22,
    type: 'purchase',
    amount: 1_600_000,
    requestedPlayers: [2],
  });
});

test('selection and amount prompts reject malformed input', () => {
  assert.equal(parseMarketSelection(' 2 ', 3), 1);
  assert.equal(parseMarketSelection('q', 3), null);
  assert.equal(parseMarketSelection('4', 3), undefined);
  assert.equal(parseMarketSelection('1x', 3), undefined);
  assert.equal(parseBidAmount(' 1360000 '), 1_360_000);
  assert.equal(parseBidAmount('1.360.000'), null);
  assert.equal(parseBidAmount('0'), null);
});

test('refuses bids on the signed-in user’s own listing', () => {
  const response = {
    ...marketResponse,
    data: {
      ...marketResponse.data,
      sales: [{ player: { id: 39771 }, price: 1_000_000, until: 2_000_000_000, user: { id: 11 } }],
    },
  };
  const market = inspectMarket(response, 39771, 11);
  assert.throws(() => checkSubmission(market, 39771, 1_360_000, 1_900_000_000, 11), /own listing/);
});

test('uses the current API version returned inside account data', () => {
  assert.equal(resolveApiVersion({ data: { version: 631 } }, '630'), '631');
  assert.equal(resolveApiVersion({ version: 631 }, '630'), '631');
  assert.equal(resolveApiVersion({}, '630'), '630');
  assert.throws(() => resolveApiVersion({}, undefined), /unavailable/);
});

test('groups players by seller while preserving player order', () => {
  const groups = groupMarketChoices([
    { name: 'Z', sellerId: 2, sellerName: 'Lucía' },
    { name: 'A', sellerId: null, sellerName: 'Mercado libre' },
    { name: 'B', sellerId: 2, sellerName: 'Lucía' },
  ]);
  assert.deepEqual(
    groups.map((group) => [group.name, group.choices.map((item) => item.name)]),
    [
      ['Lucía', ['Z', 'B']],
      ['Mercado libre', ['A']],
    ]
  );
});

test('scheduled bid chooses an amount only inside the deadline window', () => {
  const rule = validateRule({
    playerId: 39771,
    sellerId: null,
    listingPrice: 1_000_000,
    until: 2_000_000_000,
    minutesBefore: 5,
    noOtherBids: 1_100_000,
    withOtherBids: 1_500_000,
  });
  const market = inspectMarket(marketResponse, 39771, 11);
  assert.equal(decideRule(rule, market, rule.until - 301).action, 'early');
  assert.deepEqual(decideRule(rule, market, rule.until - 240, 0), {
    action: 'submit',
    amount: 1_100_000,
    bidCount: 0,
  });
  assert.equal(decideRule(rule, market, rule.until - 240, 2).amount, 1_500_000);
  assert.equal(decideRule(rule, market, rule.until - 119, 0).action, 'expired');
  assert.equal(ruleKey(rule), '39771:2000000000:free');
});

test('own waiting offer prevails even when competitors bid', () => {
  const rule = validateRule({
    playerId: 39771,
    sellerId: null,
    listingPrice: 1_000_000,
    until: 2_000_000_000,
    minutesBefore: 5,
    noOtherBids: 1_100_000,
    withOtherBids: 1_500_000,
  });
  const response = {
    ...marketResponse,
    data: {
      ...marketResponse.data,
      offers: [
        { requestedPlayers: [39771], status: 'waiting', from: { id: 11 }, amount: 1_200_000 },
      ],
    },
  };
  assert.equal(
    decideRule(rule, inspectMarket(response, 39771, 11), rule.until - 240, 2).action,
    'superseded'
  );
});
