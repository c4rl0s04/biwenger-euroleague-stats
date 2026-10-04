import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export function ruleKey(rule) {
  return `${rule.playerId}:${rule.until}:${rule.sellerId ?? 'free'}`;
}

export function validateRule(rule) {
  for (const key of ['playerId', 'until', 'listingPrice', 'noOtherBids', 'withOtherBids']) {
    if (!Number.isSafeInteger(rule[key]) || rule[key] <= 0) throw new Error(`Invalid ${key}`);
  }
  if (rule.sellerId !== null && (!Number.isSafeInteger(rule.sellerId) || rule.sellerId <= 0)) {
    throw new Error('Invalid sellerId');
  }
  if (
    !Number.isSafeInteger(rule.minutesBefore) ||
    rule.minutesBefore < 3 ||
    rule.minutesBefore > 60
  ) {
    throw new Error('Minutes before closing must be between 3 and 60');
  }
  if (rule.noOtherBids < rule.listingPrice || rule.withOtherBids < rule.listingPrice) {
    throw new Error('Both amounts must meet the listing price');
  }
  return rule;
}

export function decideRule(rule, market, nowSeconds, bidCount) {
  validateRule(rule);
  if (market.ownOffers.length)
    return { action: 'superseded', reason: 'Ya tienes una puja pendiente' };
  if (!market.listing) return { action: 'expired', reason: 'El jugador ya no está en venta' };
  if (
    market.listing.until !== rule.until ||
    (market.listing.user?.id ?? null) !== rule.sellerId ||
    market.listing.price !== rule.listingPrice
  ) {
    return { action: 'changed', reason: 'El anuncio cambió' };
  }
  if (nowSeconds < rule.until - rule.minutesBefore * 60) return { action: 'early' };
  if (nowSeconds >= rule.until - 120)
    return { action: 'expired', reason: 'Quedan menos de dos minutos' };
  if (bidCount === undefined) return { action: 'count-needed' };
  if (!Number.isSafeInteger(bidCount) || bidCount < 0) throw new Error('Invalid bid count');
  const amount = bidCount === 0 ? rule.noOtherBids : rule.withOtherBids;
  if (amount < market.listing.price || amount > market.maximumBid) {
    return { action: 'limit', reason: 'El importe ya no cumple los límites de la cuenta' };
  }
  return { action: 'submit', amount, bidCount };
}

export async function readRules(path) {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'));
    if (!Array.isArray(parsed.rules)) throw new Error('Invalid rules file');
    return parsed.rules.map(validateRule);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

export async function writeRules(path, rules) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify({ rules }, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, path);
}

export async function withLock(path, callback) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  let lock;
  try {
    lock = await open(`${path}.lock`, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
  try {
    await callback();
  } finally {
    await lock.close();
    await rm(`${path}.lock`, { force: true });
  }
  return true;
}
