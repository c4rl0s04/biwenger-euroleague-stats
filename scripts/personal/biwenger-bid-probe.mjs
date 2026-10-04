#!/usr/bin/env node

/** Personal Biwenger market probe. No application routes or database access. */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  readRules,
  writeRules,
  ruleKey,
  decideRule,
  withLock,
  validateRule,
} from './bid-rules.mjs';

const BASE_URL = 'https://biwenger.as.com/api/v2';
const RULES_PATH = join(
  homedir(),
  'Library',
  'Application Support',
  'biwenger-bid-probe',
  'rules.json'
);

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
    if (
      ![
        '--fixture',
        '--player',
        '--amount',
        '--submit',
        '--run-due',
        '--list-rules',
        '--remove-rule',
      ].includes(argument)
    ) {
      throw new Error(`Unknown argument: ${argument}`);
    }
    if (['--submit', '--run-due', '--list-rules'].includes(argument)) {
      options[argument.slice(2)] = true;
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
  if (options.fixture && options['run-due']) throw new Error('--run-due requires a live market');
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
    balance: status?.balance,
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
      sellerName: sale.user?.name ?? (sale.user?.id ? `Mánager ${sale.user.id}` : 'Mercado libre'),
      isOwnListing: String(sale.user?.id) === String(userId),
      hasOwnOffer: waitingPlayerIds.has(sale.player.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es') || a.playerId - b.playerId);
}

export function groupMarketChoices(choices) {
  const groups = new Map();
  for (const choice of choices) {
    const key = choice.sellerId === null ? 'free' : String(choice.sellerId);
    if (!groups.has(key)) groups.set(key, { name: choice.sellerName, choices: [] });
    groups.get(key).choices.push(choice);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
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

async function getBidCount(credentials, version, listing) {
  const result = await request('/market/bids', {
    ...credentials,
    version,
    method: 'POST',
    body: {
      player: listing.player.id,
      ...(listing.user?.id ? { user: listing.user.id } : {}),
    },
  });
  if (result.status !== 200 || !Number.isSafeInteger(result.data) || result.data < 0) {
    throw new Error('Biwenger did not return a valid bid count');
  }
  return result.data;
}

function displayChoices(choices) {
  console.log('\n╭─ MERCADO · PUJAS PROGRAMADAS ─────────────────────╮');
  let number = 1;
  for (const group of groupMarketChoices(choices)) {
    console.log(`│\n│ ${group.name.toUpperCase()}`);
    for (const choice of group.choices) {
      const marker = choice.isOwnListing ? '  [TUYO]' : choice.hasOwnOffer ? '  [PUJA HECHA]' : '';
      console.log(
        `│ ${String(number++).padStart(2)}  ${choice.name}  ·  ${euros(choice.price)}${marker}`
      );
    }
  }
  console.log('╰─────────────────────────────────────────────────────╯');
  return groupMarketChoices(choices).flatMap((group) => group.choices);
}

async function promptAmount(terminal, label, minimum, maximum) {
  for (;;) {
    const input = (await terminal.question(`${label} (q para salir): `)).trim();
    if (/^q$/i.test(input)) return null;
    const amount = parseBidAmount(input);
    if (amount !== null && amount >= minimum && amount <= maximum) return amount;
    console.log(`Introduce euros sin separadores entre ${euros(minimum)} y ${euros(maximum)}.`);
  }
}

async function runDue(credentials, version) {
  const acquired = await withLock(RULES_PATH, async () => {
    const rules = await readRules(RULES_PATH);
    if (!rules.some((rule) => !rule.result)) return;
    let marketResponse;
    try {
      marketResponse = await request('/market', { ...credentials, version });
    } catch (error) {
      console.error(error.message);
      return;
    }
    for (const rule of rules.filter((item) => !item.result)) {
      const now = Math.floor(Date.now() / 1000);
      let market = inspectMarket(marketResponse, rule.playerId, credentials.userId);
      let decision = decideRule(rule, market, now);
      if (decision.action === 'early') continue;
      if (decision.action === 'count-needed') {
        try {
          const bidCount = await getBidCount(credentials, version, market.listing);
          // A bid may have been entered while the bid-count request was in flight.
          const fresh = await request('/market', { ...credentials, version });
          market = inspectMarket(fresh, rule.playerId, credentials.userId);
          decision = decideRule(rule, market, Math.floor(Date.now() / 1000), bidCount);
        } catch (error) {
          console.error(`${rule.playerName}: ${error.message}`);
          continue;
        }
      }
      if (decision.action === 'submit') {
        // Claim the rule on disk before POST. A timeout stays uncertain and is never retried.
        rule.result = 'attempted';
        rule.attemptedAt = new Date().toISOString();
        rule.amount = decision.amount;
        rule.observedBids = decision.bidCount;
        await writeRules(RULES_PATH, rules);
        try {
          checkSubmission(
            market,
            rule.playerId,
            decision.amount,
            Date.now() / 1000,
            credentials.userId
          );
          await sendOffer(
            credentials,
            version,
            buildPurchaseOffer(rule.playerId, decision.amount, rule.sellerId)
          );
          rule.result = 'submitted';
        } catch (error) {
          rule.result = 'uncertain';
          rule.reason = error.message;
          console.error(`${rule.playerName}: ${error.message}`);
        }
      } else {
        rule.result = decision.action;
        rule.reason = decision.reason;
      }
      await writeRules(RULES_PATH, rules);
    }
  });
  if (!acquired) console.log('Otra ejecución ya está procesando las reglas.');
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
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let visible = displayChoices(choices);
    let selectedIndex;
    while (selectedIndex === undefined) {
      const answer = await terminal.question('\nNúmero, /texto para filtrar, o q para salir: ');
      if (answer.trim().startsWith('/')) {
        const query = answer.trim().slice(1).toLocaleLowerCase('es');
        const filtered = choices.filter((choice) =>
          `${choice.name} ${choice.sellerName}`.toLocaleLowerCase('es').includes(query)
        );
        visible = displayChoices(filtered);
        if (!visible.length)
          console.log('No hay coincidencias. Usa / para volver a mostrar todos.');
        continue;
      }
      selectedIndex = parseMarketSelection(answer, visible.length);
      if (selectedIndex === undefined) console.log('Número no válido.');
    }
    if (selectedIndex === null) return;
    const selected = visible[selectedIndex];
    const market = inspectMarket(response, selected.playerId, credentials.userId);
    console.log(`\n╭─ ${selected.name.toUpperCase()} ─────────────────────`);
    console.log(`│ Vendedor       ${selected.sellerName}`);
    console.log(`│ Precio         ${euros(selected.price)}`);
    console.log(`│ Cierre         ${localDeadline(selected.until)}`);
    console.log(`│ Tu saldo       ${euros(market.balance)}`);
    console.log(`│ Puja máxima    ${euros(market.maximumBid)}`);
    if (market.ownOffers.length) {
      console.log(
        `│ Tu puja        ${market.ownOffers.map((offer) => euros(offer.amount)).join(', ')}`
      );
    }
    console.log('╰─────────────────────────────────────────────────────');
    if (selected.isOwnListing) {
      console.log('Este jugador es tuyo. No puedes pujar por él.');
      return;
    }
    if (market.ownOffers.length)
      console.log('Tu puja pendiente prevalecerá; esta regla no enviará otra mientras exista.');
    if (market.ownOffers.length) {
      console.log('No se consulta el contador porque ya tienes una puja pendiente.');
    } else {
      const bidCount = await getBidCount(credentials, version, market.listing);
      console.log(`Pujas actuales: ${bidCount}. Biwenger no muestra aquí sus importes.`);
    }
    if (market.maximumBid < selected.price) {
      console.log('Tu puja máxima actual es inferior al precio de venta.');
      return;
    }
    const noOtherBids = await promptAmount(
      terminal,
      'Importe si no hay otras pujas',
      selected.price,
      market.maximumBid
    );
    if (noOtherBids === null) return;
    const withOtherBids = await promptAmount(
      terminal,
      'Importe si hay una o más pujas',
      selected.price,
      market.maximumBid
    );
    if (withOtherBids === null) return;
    const minutesInput = (
      await terminal.question('Minutos antes del cierre [5, entre 3 y 60]: ')
    ).trim();
    const minutesBefore = minutesInput === '' ? 5 : Number(minutesInput);
    const rule = validateRule({
      playerId: selected.playerId,
      playerName: selected.name,
      sellerId: selected.sellerId,
      sellerName: selected.sellerName,
      listingPrice: selected.price,
      until: selected.until,
      noOtherBids,
      withOtherBids,
      minutesBefore,
    });
    console.log(
      `\n${selected.name}: ${euros(noOtherBids)} sin otras pujas / ${euros(withOtherBids)} con otras pujas.`
    );
    console.log(
      `Ejecución desde ${localDeadline(selected.until - minutesBefore * 60)}; cierre ${localDeadline(selected.until)}.`
    );
    const confirmation = await terminal.question('Para guardar la regla escribe SI: ');
    if (confirmation.trim() !== 'SI') return;
    const acquired = await withLock(RULES_PATH, async () => {
      const rules = await readRules(RULES_PATH);
      const previous = rules.findIndex((item) => ruleKey(item) === ruleKey(rule));
      if (previous >= 0) {
        if (['attempted', 'uncertain', 'submitted'].includes(rules[previous].result)) {
          throw new Error(
            'Esta regla ya intentó enviar una puja; comprueba Biwenger antes de cambiarla.'
          );
        }
        rules[previous] = rule;
      } else rules.push(rule);
      await writeRules(RULES_PATH, rules);
    });
    if (!acquired) throw new Error('El programador está procesando reglas; vuelve a intentarlo.');
    console.log(`Regla guardada. El programador ejecutará --run-due cada minuto.`);
  } finally {
    terminal.close();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options['list-rules'] || options['remove-rule']) {
    const rules = await readRules(RULES_PATH);
    if (options['remove-rule']) {
      const acquired = await withLock(RULES_PATH, async () => {
        const current = await readRules(RULES_PATH);
        const remaining = current.filter(
          (rule) => String(rule.playerId) !== options['remove-rule']
        );
        if (remaining.length === current.length) throw new Error('No rule for that player');
        await writeRules(RULES_PATH, remaining);
      });
      if (!acquired) throw new Error('El programador está procesando reglas; vuelve a intentarlo.');
      console.log(`Regla eliminada para el jugador ${options['remove-rule']}.`);
    } else {
      for (const rule of rules)
        console.log(
          `${rule.playerId} ${rule.playerName} · ${localDeadline(rule.until)} · ${rule.result ?? 'pendiente'}`
        );
      if (!rules.length) console.log('No hay reglas guardadas.');
    }
    return;
  }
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
    if (options['run-due']) {
      await runDue(credentials, version);
      return;
    }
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
