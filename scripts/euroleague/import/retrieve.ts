import type { PoolClient } from 'pg';
import { readFile } from 'node:fs/promises';
import { hash, SEASON, teamLogoUrl, type Asset } from '../types';
import { validateImage } from '../validate';

export type AssetMappingRow = Record<string, unknown>;

export function readCollection(path: string) {
  return readFile(path, 'utf8');
}

export async function retrieveValidatedImage(url: string, kind: Asset['kind']) {
  const resolved = kind === 'team' ? teamLogoUrl(url) : url;
  return { url: resolved, validation: await validateImage(resolved, kind) };
}

export async function snapshot(db: PoolClient) {
  const season = (await db.query('SELECT status FROM seasons WHERE id=$1', [SEASON])).rows[0];
  if (season?.status !== 'active') throw new Error(`${SEASON} must be active`);

  const teams = (
    await db.query(
      "SELECT to_jsonb(m) AS row FROM official_team_mappings m WHERE season_id=$1 AND provider='euroleague_advanced' ORDER BY id",
      [SEASON]
    )
  ).rows.map((r) => r.row as AssetMappingRow);

  const mappings = (
    await db.query(
      "SELECT to_jsonb(m) AS row FROM official_player_mappings m WHERE season_id=$1 AND provider='euroleague_advanced' ORDER BY id",
      [SEASON]
    )
  ).rows.map((r) => r.row as AssetMappingRow);

  const target = hash(
    (
      await db.query(
        'SELECT current_database() AS database, system_identifier::text FROM pg_control_system()'
      )
    ).rows[0]
  );

  return { teams, mappings, target };
}
