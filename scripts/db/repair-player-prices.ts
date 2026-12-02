import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { createCliPool, isLocalDatabaseTarget } from '../../src/lib/db/cli';
import {
  activePriceRepairSeason,
  readPlayerPriceDrift,
  repairPlayerPrices,
} from '../../src/lib/db/mutations/player-price-repair';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const allowRemote = args.has('--allow-remote') || process.env.ALLOW_REMOTE_PRICE_REPAIR === 'true';

const pool = createCliPool();

function requireSafetyConfirmations() {
  if (!allowRemote && !isLocalDatabaseTarget()) {
    throw new Error(
      'Refusing to run price repair against a remote-looking database without explicit approval.\n' +
        'Set ALLOW_REMOTE_PRICE_REPAIR=true or pass --allow-remote after backing up data.'
    );
  }
}

function printSummary(
  rows: Awaited<ReturnType<typeof readPlayerPriceDrift>>,
  mode: 'audit' | 'applied'
) {
  if (rows.length === 0) {
    console.log(
      `✅ No price drift found. All player_seasons.price match the latest market_values.`
    );
    return;
  }

  console.log(`\nFound ${rows.length} players with drifting cached prices (${mode}):\n`);
  for (const row of rows) {
    const direction = (row.delta || 0) > 0 ? '+' : '';
    console.log(
      `  - [${row.id}] ${row.name}: cached=${row.stored_price?.toLocaleString() ?? 'null'} -> latest=${row.latest_price?.toLocaleString() ?? 'null'} (delta: ${direction}${row.delta?.toLocaleString() ?? '0'}) as of ${row.latest_date}`
    );
  }
}

async function main() {
  requireSafetyConfirmations();

  console.log(`🔍 Checking for player price drift against market_values history...`);
  const requestedSeason = process.argv
    .slice(2)
    .find((arg) => arg.startsWith('--season='))
    ?.slice(9);
  if (apply && !requestedSeason) throw new Error('--apply requires --season=<active-season-id>.');
  const season = await activePriceRepairSeason(pool, requestedSeason);

  if (!apply) {
    printSummary(await readPlayerPriceDrift(pool, season), 'audit');
    console.log('\nAudit complete.');
    console.log(
      'No data was changed. Pass --apply --season=<active-season-id> to update player_seasons.price from market_values.'
    );
    return;
  }

  const repaired = await repairPlayerPrices(pool, season);
  printSummary(repaired, 'applied');
}

main()
  .catch((error) => {
    console.error('Player price repair failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
