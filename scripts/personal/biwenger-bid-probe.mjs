#!/usr/bin/env node

/** Personal Biwenger market probe. No application routes or database access. */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BASE_URL = 'https://biwenger.as.com/api/v2';

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
  return number;
}

function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (!['--fixture', '--player', '--amount', '--submit'].includes(argument)) {
      throw new Error(`Unknown argument: ${argument}`);
    }
    if (argument === '--submit') {
      options.submit = true;
    } else {
      if (!args[index + 1] || args[index + 1].startsWith('--')) {
        throw new Error(`Missing value for ${argument}`);
      }
      options[argument.slice(2)] = args[++index];
    }
  }
  if (options.player !== undefined) options.player = positiveInteger(options.player, 'player');
  if (options.amount !== undefined) options.amount = positiveInteger(options.amount, 'amount');
  if (options.amount !== undefined && options.player === undefined) {
    throw new Error('--amount requires --player');
  }
  if (options.submit && (options.fixture || !options.player || !options.amount)) {
    throw new Error('--submit requires a live market, --player and --amount');
  }
  return options;
}

export function inspectMarket(response, playerId) {
  if (!response || response.status !== 200 || !response.data) {
    throw new Error('Unexpected Biwenger market response');
  }
  const { sales, offers, status } = response.data;
  if (!Array.isArray(sales) || !Array.isArray(offers)) {
    throw new Error('Market response must include sales and offers arrays');
  }
  const listing = playerId
    ? sales.find((sale) => sale?.player?.id === playerId)
    : undefined;
  const ownOffers = playerId
    ? offers.filter((offer) => offer?.requestedPlayers?.includes(playerId) && offer.status === 'waiting')
    : [];
  return {
    listingCount: sales.length,
    ownOfferCount: offers.length,
    listing,
    ownOffers,
    maximumBid: status?.maximumBid,
  };
}

export function buildPurchaseOffer(playerId, amount) {
  return {
    to: null,
    type: 'purchase',
    amount: positiveInteger(amount, 'amount'),
    requestedPlayers: [positiveInteger(playerId, 'player')],
  };
}

export function checkSubmission(market, playerId, amount, nowSeconds = Date.now() / 1000) {
  const { listing, ownOffers, maximumBid } = market;
  if (!listing) throw new Error(`Player ${playerId} is not in the current market sales`);
  if (ownOffers.length) throw new Error(`Player ${playerId} already has a waiting offer from this account`);
  if (!Number.isSafeInteger(listing.until) || listing.until <= nowSeconds + 120) {
    throw new Error('Listing closes within two minutes or has no valid deadline');
  }
  if (!Number.isSafeInteger(listing.price) || amount < listing.price) {
    throw new Error('Amount is below the listing price or listing price is invalid');
  }
  if (!Number.isSafeInteger(maximumBid) || amount > maximumBid) {
    throw new Error('Amount exceeds the account maximum bid or the limit is unavailable');
  }
}

async function request(path, { method = 'GET', body, token, leagueId, userId, version }) {
  const url = new URL(`${BASE_URL}${path}`);
  if (version && path !== '/account') url.searchParams.set('v', version);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
        'X-League': leagueId,
        'X-User': userId,
        Accept: 'application/json, text/plain, */*',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error(`${method} ${path} failed; result unknown. Inspect Biwenger before retrying`);
  }
  if (!response.ok) throw new Error(`${method} ${path} returned HTTP ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${method} ${path} returned non-JSON data`);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options.fixture) {
    const localEnvPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env.local');
    if (existsSync(localEnvPath)) process.loadEnvFile(localEnvPath);
  }
  const credentials = {
    token: process.env.BIWENGER_TOKEN,
    leagueId: process.env.BIWENGER_LEAGUE_ID,
    userId: process.env.BIWENGER_USER_ID,
  };
  let response;
  let version;
  if (options.fixture) {
    response = JSON.parse(await readFile(options.fixture, 'utf8'));
  } else {
    if (!credentials.token || !credentials.leagueId || !credentials.userId) {
      throw new Error('Set BIWENGER_TOKEN, BIWENGER_LEAGUE_ID and BIWENGER_USER_ID for a live probe');
    }
    const account = await request('/account', credentials);
    version = account.version ?? process.env.BIWENGER_API_VERSION_FALLBACK;
    if (!version) throw new Error('API version unavailable from /account and fallback');
    response = await request('/market', { ...credentials, version });
  }

  const market = inspectMarket(response, options.player);
  console.log(`Market listings: ${market.listingCount}; own offers: ${market.ownOfferCount}`);
  if (!options.player) {
    console.log('Use --player ID to inspect one listing. This response has no competing-bid count.');
    return;
  }
  if (!market.listing) {
    console.log(`Player ${options.player}: no current listing`);
    return;
  }
  console.log(JSON.stringify({
    playerId: options.player,
    listingPrice: market.listing.price,
    closesAt: new Date(market.listing.until * 1000).toISOString(),
    sellerId: market.listing.user?.id ?? null,
    ownWaitingOffers: market.ownOffers.map((offer) => ({ id: offer.id, amount: offer.amount })),
    competingBidCount: 'not present in /market response',
  }, null, 2));

  if (options.amount === undefined) return;
  const body = buildPurchaseOffer(options.player, options.amount);
  console.log(`Offer payload: ${JSON.stringify(body)}`);
  if (!options.submit) {
    console.log('Preview only. Add --submit with a live market to send one POST /offers.');
    return;
  }

  checkSubmission(market, options.player, options.amount);
  const result = await request('/offers', {
    ...credentials,
    version,
    method: 'POST',
    body,
  });
  if (typeof result.status === 'number' && result.status >= 400) {
    throw new Error('POST /offers returned a provider error; inspect Biwenger before retrying');
  }
  console.log(`Offer submitted. Provider offer ID: ${result.data?.id ?? 'not returned'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
