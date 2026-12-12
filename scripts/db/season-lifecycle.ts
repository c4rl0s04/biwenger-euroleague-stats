import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dotenv from 'dotenv';
import type { Pool, PoolClient } from 'pg';
import { getSeasonConfig, validateSeasonConfig } from '../../src/lib/config';
import { createCliPool } from '../../src/lib/db/cli';
import { inTransaction } from '../../src/lib/db/transaction';

const SYNC_LOCK_KEYS = [823744, 823745];

function requireBackupConfirmation() {
  if (process.env.BACKUP_CONFIRMED !== 'true') {
    throw new Error('BACKUP_CONFIRMED=true is required before mutating season lifecycle state.');
  }
}

export function withSeasonLifecycleLock<T>(
  pool: Pick<Pool, 'connect'>,
  run: (client: PoolClient) => Promise<T>
): Promise<T> {
  return inTransaction(pool, async (client) => {
    for (const key of SYNC_LOCK_KEYS) {
      const result = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_xact_lock($1) AS locked',
        [key]
      );
      if (!result.rows[0]?.locked) {
        throw new Error(`A sync appears to be running; advisory lock ${key} is unavailable.`);
      }
    }
    return run(client);
  });
}

async function freezeSeason(pool: Pool) {
  if (!process.env.SEASON_ID?.trim()) {
    throw new Error('SEASON_ID is required when freezing a season.');
  }
  const seasonId = getSeasonConfig().ID;
  requireBackupConfirmation();
  const frozen = await withSeasonLifecycleLock(pool, async (client) => {
    const result = await client.query<{ frozen_at: Date }>(
      `UPDATE seasons SET status = 'frozen', frozen_at = COALESCE(frozen_at, NOW()), updated_at = NOW()
       WHERE id = $1 RETURNING frozen_at`,
      [seasonId]
    );
    if (result.rowCount !== 1) throw new Error(`Season ${seasonId} was not found.`);
    return result.rows[0];
  });
  console.log(`Season ${seasonId} frozen at ${frozen.frozen_at}.`);
}

async function createNextSeason(pool: Pool) {
  const configuredSeason = validateSeasonConfig({ requireToken: false });
  const seasonId =
    process.env.NEXT_SEASON_ID?.trim() || process.env.SEASON_ID?.trim() || configuredSeason.ID;
  const seasonName =
    process.env.NEXT_SEASON_NAME?.trim() ||
    process.env.SEASON_NAME?.trim() ||
    configuredSeason.NAME;
  const euroleagueCode =
    process.env.EUROLEAGUE_SEASON_CODE?.trim() || configuredSeason.EUROLEAGUE_CODE;
  const startDate = process.env.LEAGUE_START_DATE?.trim() || configuredSeason.START_DATE;
  const endDate = process.env.SEASON_END_DATE?.trim() || null;
  const sourceLeagueId =
    process.env.BIWENGER_LEAGUE_ID?.trim() || configuredSeason.BIWENGER_LEAGUE_ID;

  requireBackupConfirmation();
  const ready = await withSeasonLifecycleLock(pool, async (client) => {
    const active = await client.query<{ id: string }>(
      "SELECT id FROM seasons WHERE status = 'active'"
    );
    if (active.rowCount && active.rows.some((row) => row.id !== seasonId)) {
      throw new Error(
        `Another season is already active: ${active.rows.map((row) => row.id).join(', ')}. Freeze it before creating a new active season.`
      );
    }

    const inserted = await client.query(
      `
      INSERT INTO seasons (
        id,
        name,
        status,
        is_sync_enabled,
        euroleague_code,
        starts_at,
        ends_at,
        source_league_id,
        notes,
        created_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        'active',
        true,
        $3,
        $4,
        $5,
        $6,
        $7,
        NOW(),
        NOW()
      )
      ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name,
          status = 'active',
          is_sync_enabled = true,
          euroleague_code = EXCLUDED.euroleague_code,
          starts_at = EXCLUDED.starts_at,
          ends_at = EXCLUDED.ends_at,
          source_league_id = EXCLUDED.source_league_id,
          notes = EXCLUDED.notes,
          updated_at = NOW()
      RETURNING id, name, status, source_league_id
    `,
      [
        seasonId,
        seasonName,
        euroleagueCode,
        startDate,
        endDate,
        sourceLeagueId,
        'Provisioned via db:season:create-next',
      ]
    );

    return inserted.rows[0];
  });
  console.log(`Season ${seasonId} ready:`, ready);
}

async function main() {
  const command = process.argv[2];
  if (!['freeze', 'create-next'].includes(command)) {
    throw new Error('Usage: tsx scripts/db/season-lifecycle.ts <freeze|create-next>');
  }

  dotenv.config({ path: '.env.local' });
  dotenv.config();
  const pool = createCliPool();

  try {
    if (command === 'freeze') {
      await freezeSeason(pool);
      return;
    }

    if (command === 'create-next') {
      await createNextSeason(pool);
      return;
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('Season lifecycle command failed:', error);
    process.exitCode = 1;
  });
}
