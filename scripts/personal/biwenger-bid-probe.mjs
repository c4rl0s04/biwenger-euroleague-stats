#!/usr/bin/env node

/** Personal Biwenger market probe. No application routes or database access. */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';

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

export function inspectMarket(response, playerId, userId) {
  if (!response || response.status !== 200 || !response.data) {
    throw new Error('Unexpected Biwenger market response');
  }
  const { sales, offers, status } = response.data;
  if (!Array.isArray(sales) || !Array.isArray(offers)) {
    throw new Error('Market response must include sales and offers arrays');
  }
  const listing = playerId ? sales.find((sale) => sale?.player?.id === playerId) : undefined;
  const ownOffers = playerId
    ? offers.filter(
        (offer) =>
          offer?.requestedPlayers?.includes(playerId) &&
          offer.status === 'waiting' &&
          (!userId || String(offer.from?.id) === String(userId))
      )
    : [];
  return {
    listingCount: sales.length,
    offerCount: offers.length,
    listing,
    ownOffers,
    maximumBid: status?.maximumBid,
  };
}

export function buildPurchaseOffer(playerId, amount, sellerId = null) {
  return {
    to: sellerId === null ? null : positiveInteger(sellerId, 'seller'),
    type: 'purchase',
    amount: positiveInteger(amount, 'amount'),
    requestedPlayers: [positiveInteger(playerId, 'player')],
  };
}

export function checkSubmission(market, playerId, amount, nowSeconds = Date.now() / 1000, userId) {
  const { listing, ownOffers, maximumBid } = market;
  if (!listing) throw new Error(`Player ${playerId} is not in the current market sales`);
  if (userId && String(listing.user?.id) === String(userId)) {
    throw new Error('You cannot bid on your own listing');
  }
  if (ownOffers.length)
    throw new Error(`Player ${playerId} already has a waiting offer from this account`);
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

export function buildMarketChoices(marketResponse, catalogueResponse, userId) {
  const sales = marketResponse?.data?.sales;
  const players = catalogueResponse?.data?.players;
  if (!Array.isArray(sales) || !players || typeof players !== 'object') {
    throw new Error('Unable to build the market player list');
  }
  const waitingPlayerIds = new Set(
    (marketResponse.data.offers ?? [])
      .filter((offer) => offer.status === 'waiting' && String(offer.from?.id) === String(userId))
      .flatMap((offer) => offer.requestedPlayers ?? [])
  );
  return sales
    .filter((sale) => Number.isSafeInteger(sale?.player?.id) && Number.isSafeInteger(sale.price))
    .map((sale) => ({
      playerId: sale.player.id,
      name: players[sale.player.id]?.name || `Jugador ${sale.player.id}`,
      price: sale.price,
      until: sale.until,
      sellerId: sale.user?.id ?? null,
      isOwnListing: String(sale.user?.id) === String(userId),
      hasOwnOffer: waitingPlayerIds.has(sale.player.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es') || a.playerId - b.playerId);
}

export function parseMarketSelection(input, count) {
  const trimmed = input.trim();
  if (/^q$/i.test(trimmed)) return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const index = Number(trimmed) - 1;
  return Number.isSafeInteger(index) && index >= 0 && index < count ? index : undefined;
}

export function parseBidAmount(input) {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function resolveApiVersion(account, fallback) {
  const version = account?.data?.version ?? account?.version ?? fallback;
  if (typeof version !== 'string' && typeof version !== 'number') {
    throw new Error('API version unavailable from /account and fallback');
  }
  const value = String(version).trim();
  if (!/^\d+$/.test(value)) throw new Error('Invalid Biwenger API version');
  return value;
}

function euros(amount) {
  return `${new Intl.NumberFormat('es-ES').format(amount)} €`;
}

function localDeadline(until) {
  return new Date(until * 1000).toLocaleString('es-ES', {
    timeZone: 'Europe/Madrid',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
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
  if (!response.ok) {
    let detail = '';
    try {
      const errorBody = await response.json();
      const message = errorBody?.message ?? errorBody?.error?.message;
      if (
        typeof message === 'string' &&
        message.length <= 160 &&
        !/token|bearer|authorization|password|cookie/i.test(message)
      ) {
        detail = `: ${message.replace(/[\r\n\t]/g, ' ')}`;
      }
    } catch {
      // The status alone is enough when the provider does not return JSON.
    }
    throw new Error(`${method} ${path} returned HTTP ${response.status}${detail}`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(`${method} ${path} returned non-JSON data`);
  }
}

async function sendOffer(credentials, version, body) {
  const result = await request('/offers', {
    ...credentials,
    version,
    method: 'POST',
    body,
  });
  if (typeof result.status === 'number' && result.status >= 400) {
    throw new Error('POST /offers returned a provider error; inspect Biwenger before retrying');
  }
  console.log(`Oferta enviada. ID de Biwenger: ${result.data?.id ?? 'no devuelto'}`);
}

async function runInteractive(response, credentials, version) {
  if (!process.stdin.isTTY) {
    throw new Error('El modo interactivo necesita una terminal; usa --player y --amount sin ella');
  }
  const catalogue = await request('/competitions/euroleague/data?lang=es', {
    ...credentials,
    version,
  });
  const choices = buildMarketChoices(response, catalogue, credentials.userId);
  if (!choices.length) {
    console.log('No hay jugadores disponibles en el mercado.');
    return;
  }
  console.log('\nJugadores en el mercado:');
  for (const [index, choice] of choices.entries()) {
    const owned = choice.isOwnListing
      ? ' · tu jugador'
      : choice.hasOwnOffer
        ? ' · ya tienes una oferta pendiente'
        : '';
    console.log(
      `${String(index + 1).padStart(2)}. ${choice.name} [${choice.playerId}] · ${euros(choice.price)}${owned}`
    );
  }

  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let selectedIndex;
    while (selectedIndex === undefined) {
      selectedIndex = parseMarketSelection(
        await terminal.question('\nElige un número (q para salir): '),
        choices.length
      );
      if (selectedIndex === undefined) console.log('Número no válido.');
    }
    if (selectedIndex === null) return;
    const selected = choices[selectedIndex];
    console.log(
      `\n${selected.name} · precio: ${euros(selected.price)} · cierre: ${localDeadline(selected.until)}`
    );
    if (selected.isOwnListing) {
      console.log('Este jugador es tuyo. No puedes pujar por él.');
      return;
    }
    if (selected.hasOwnOffer) {
      console.log('Ya tienes una oferta pendiente por este jugador. No se enviará otra.');
      return;
    }

    let amount;
    while (amount === undefined) {
      const answer = await terminal.question(
        '¿Cuánto quieres pujar? Introduce euros sin separadores (q para salir): '
      );
      if (/^q$/i.test(answer.trim())) return;
      const parsed = parseBidAmount(answer);
      if (parsed === null) {
        console.log('Introduce un importe entero positivo, por ejemplo 1360000.');
      } else {
        try {
          checkSubmission(
            inspectMarket(response, selected.playerId, credentials.userId),
            selected.playerId,
            parsed,
            Date.now() / 1000,
            credentials.userId
          );
          amount = parsed;
        } catch (error) {
          console.log(error.message);
          if (/already has|closes within/.test(error.message)) return;
        }
      }
    }

    console.log(
      `\nResumen: ${selected.name} · puja ${euros(amount)} · cierre ${localDeadline(selected.until)}`
    );
    const confirmation = await terminal.question('Para enviar la puja escribe SI: ');
    if (confirmation.trim() !== 'SI') {
      console.log('Puja cancelada.');
      return;
    }

    // Refresh the market after confirmation to avoid acting on a stale listing or an offer
    // created in another tab while this prompt was open.
    const freshResponse = await request('/market', { ...credentials, version });
    const freshMarket = inspectMarket(freshResponse, selected.playerId, credentials.userId);
    checkSubmission(freshMarket, selected.playerId, amount, Date.now() / 1000, credentials.userId);
    if (
      freshMarket.listing.price !== selected.price ||
      freshMarket.listing.until !== selected.until ||
      (freshMarket.listing.user?.id ?? null) !== selected.sellerId
    ) {
      throw new Error('El anuncio cambió mientras preparabas la puja. Repite la selección.');
    }
    await sendOffer(
      credentials,
      version,
      buildPurchaseOffer(selected.playerId, amount, selected.sellerId)
    );
  } finally {
    terminal.close();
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
      throw new Error(
        'Set BIWENGER_TOKEN, BIWENGER_LEAGUE_ID and BIWENGER_USER_ID for a live probe'
      );
    }
    const account = await request('/account', credentials);
    version = resolveApiVersion(account, process.env.BIWENGER_API_VERSION_FALLBACK);
    response = await request('/market', { ...credentials, version });
  }

  const market = inspectMarket(response, options.player, credentials.userId);
  if (process.argv.length === 2) {
    await runInteractive(response, credentials, version);
    return;
  }
  console.log(`Market listings: ${market.listingCount}; account offers: ${market.offerCount}`);
  if (!options.player) {
    console.log(
      'Use --player ID to inspect one listing. This response has no competing-bid count.'
    );
    return;
  }
  if (!market.listing) {
    console.log(`Player ${options.player}: no current listing`);
    return;
  }
  console.log(
    JSON.stringify(
      {
        playerId: options.player,
        listingPrice: market.listing.price,
        closesAt: new Date(market.listing.until * 1000).toISOString(),
        sellerId: market.listing.user?.id ?? null,
        ownWaitingOffers: market.ownOffers.map((offer) => ({ id: offer.id, amount: offer.amount })),
        competingBidCount: 'not present in /market response',
      },
      null,
      2
    )
  );

  if (options.amount === undefined) return;
  const body = buildPurchaseOffer(options.player, options.amount, market.listing.user?.id ?? null);
  console.log(`Offer payload: ${JSON.stringify(body)}`);
  if (!options.submit) {
    console.log('Preview only. Add --submit with a live market to send one POST /offers.');
    return;
  }

  checkSubmission(market, options.player, options.amount, Date.now() / 1000, credentials.userId);
  await sendOffer(credentials, version, body);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
