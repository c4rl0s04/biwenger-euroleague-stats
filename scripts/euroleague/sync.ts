import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import type { PoolClient } from 'pg';
import { prepareOfficialMappingMutations } from '../../src/lib/db/mutations/official/mappings';
import { createCliPool } from '../../src/lib/db/cli';
import {
  hash,
  SEASON,
  DEFAULT_COLLECTION_PATH,
  type Manifest,
  type Asset,
  collectionSchema,
  manifestSchema,
  teamLogoUrl,
} from './types';
import { validateImage } from './validate';

type Row = Record<string, unknown>;

export async function snapshot(db: PoolClient) {
  const season = (await db.query('SELECT status FROM seasons WHERE id=$1', [SEASON])).rows[0];
  if (season?.status !== 'active') throw new Error(`${SEASON} must be active`);

  const teams = (
    await db.query(
      "SELECT to_jsonb(m) AS row FROM official_team_mappings m WHERE season_id=$1 AND provider='euroleague_advanced' ORDER BY id",
      [SEASON]
    )
  ).rows.map((r) => r.row as Row);

  const mappings = (
    await db.query(
      "SELECT to_jsonb(m) AS row FROM official_player_mappings m WHERE season_id=$1 AND provider='euroleague_advanced' ORDER BY id",
      [SEASON]
    )
  ).rows.map((r) => r.row as Row);

  const target = hash(
    (
      await db.query(
        'SELECT current_database() AS database, system_identifier::text FROM pg_control_system()'
      )
    ).rows[0]
  );

  return { teams, mappings, target };
}

export function preview(assets: Asset[], state: Awaited<ReturnType<typeof snapshot>>) {
  const entries: Omit<Manifest['entries'][number], 'validation'>[] = [];
  const unresolved: Manifest['unresolved'] = [];
  const playerUrlCounts = new Map<string, number>();
  for (const asset of assets) {
    if (asset.kind === 'player' && asset.url) {
      playerUrlCounts.set(asset.url, (playerUrlCounts.get(asset.url) ?? 0) + 1);
    }
  }

  const targets = new Set<string>();
  for (const asset of assets) {
    const candidates =
      asset.kind === 'player'
        ? state.mappings.filter((row) => row.provider_player_code === asset.code)
        : state.teams.filter((row) => row.provider_team_code === asset.code);
    if (candidates.length !== 1) {
      unresolved.push({
        name: asset.name,
        reason: `Official ${asset.kind} code ${asset.code} missing or ambiguous`,
      });
      continue;
    }

    const before = candidates[0];
    const code = asset.kind === 'player' ? asset.code : String(before.provider_team_code);
    const key = `${asset.kind}:${code}`;
    if (targets.has(key)) throw new Error(`Duplicate official asset: ${key}`);
    targets.add(key);

    const isPlaceholder =
      asset.kind === 'player' && asset.url && (playerUrlCounts.get(asset.url) ?? 0) > 1;
    entries.push({ ...asset, code, before, url: isPlaceholder ? null : asset.url });
  }

  return { entries, unresolved };
}

function savedImage(row: Row, kind: Asset['kind']) {
  const raw = row.raw_payload as { website_image?: { collected_at?: string } } | null;
  return {
    url: kind === 'player' ? row.image_url : row.crest_url,
    provenance: raw?.website_image ?? null,
  };
}

export async function applyManifest(db: PoolClient, manifest: Manifest, digest: string) {
  if (hash(manifest) !== digest) throw new Error('Manifest digest mismatch');
  await db.query('BEGIN');
  try {
    await db.query("SET LOCAL lock_timeout='5s'");
    for (const key of [823744, 823745]) {
      if (
        !(await db.query('SELECT pg_try_advisory_xact_lock($1) AS locked', [key])).rows[0].locked
      ) {
        throw new Error('A synchronization or import is already running under advisory lock');
      }
    }

    await db.query(
      'LOCK TABLE seasons, official_player_mappings, official_team_mappings IN SHARE ROW EXCLUSIVE MODE'
    );

    const state = await snapshot(db);
    if (state.target !== manifest.target) throw new Error('Database target fingerprint mismatch');

    const mutations = prepareOfficialMappingMutations(db, manifest.season);
    const players = new Map(state.mappings.map((row) => [row.provider_player_code, row]));
    const teams = new Map(state.teams.map((row) => [row.provider_team_code, row]));
    let updatedPortraits = 0;
    let updatedCrests = 0;
    for (const entry of manifest.entries) {
      if (!entry.url || !entry.validation) continue;
      const row = (entry.kind === 'player' ? players : teams).get(entry.code);
      if (!row) throw new Error(`Official ${entry.kind} missing: ${entry.code}`);
      const current = savedImage(row, entry.kind);
      const previous = savedImage(entry.before, entry.kind);
      if (current.url === entry.url && current.provenance) continue;
      const newerImage =
        current.provenance?.collected_at &&
        Date.parse(current.provenance.collected_at) > Date.parse(manifest.collectedAt);
      if (newerImage || hash(current) !== hash(previous)) {
        throw new Error(`Official image changed after comparison for ${entry.kind} ${entry.code}.`);
      }
      const provenance = {
        source: 'euroleague_website',
        page: entry.page,
        collected_at: manifest.collectedAt,
        manifest: digest,
      };
      if (entry.kind === 'player') {
        await mutations.updateWebsitePlayerPortrait(entry.code, entry.url, provenance);
        updatedPortraits++;
      } else {
        await mutations.updateWebsiteTeamCrest(entry.code, entry.url, provenance);
        updatedCrests++;
      }
    }

    await db.query('COMMIT');
    return { updatedPortraits, updatedCrests };
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      input: { type: 'string', default: DEFAULT_COLLECTION_PATH },
      'dry-run': { type: 'boolean', default: false },
      apply: { type: 'boolean', default: false },
      manifest: { type: 'string' },
    },
  });
  const isDryRun = values['dry-run'];
  const isApply = values.apply;

  if (!isDryRun && !isApply) {
    console.log('Usage:');
    console.log('  Preview / Dry-Run: npx tsx scripts/euroleague/sync.ts --dry-run');
    console.log('  Apply to DB:       npx tsx scripts/euroleague/sync.ts --apply');
    return;
  }

  const inputRaw = await readFile(values.input!, 'utf8');
  const collection = collectionSchema.parse(JSON.parse(inputRaw));

  dotenv.config({ path: ['.env.local', '.env'], quiet: true });
  const pool = createCliPool({ max: 1 });
  const db = await pool.connect();

  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const state = await snapshot(db);
    await db.query('COMMIT');

    const plan = preview(collection.assets, state);
    plan.unresolved.push(...collection.missing);

    console.log(`\nValidating image assets via CDN...`);
    const entries = [];
    for (const entry of plan.entries) {
      if (entry.url) {
        try {
          const url = entry.kind === 'team' ? teamLogoUrl(entry.url) : entry.url;
          const val = await validateImage(url, entry.kind);
          entries.push({ ...entry, url, validation: val });
        } catch {
          if (entry.kind === 'team')
            console.warn(
              `Team logo validation failed for ${entry.name}; preserving existing logo.`
            );
          // Preserve the stored image when validation fails.
          entries.push({ ...entry, url: null, validation: null });
        }
      } else {
        entries.push({ ...entry, validation: null });
      }
    }

    const manifest = manifestSchema.parse({
      version: 1,
      season: SEASON,
      collectedAt: collection.collectedAt,
      target: state.target,
      entries,
      unresolved: plan.unresolved,
    });

    const digest = hash(manifest);
    const playerEntries = entries.filter((e) => e.kind === 'player');
    const teamEntries = entries.filter((e) => e.kind === 'team');
    const realPhotos = playerEntries.filter((e) => e.url !== null);
    console.log('\n============================================================');
    console.log(`          EUROLEAGUE SYNC REPORT (${SEASON})`);
    console.log('============================================================');
    console.log(
      `Roster Assets Ready:        ${entries.length} (${playerEntries.length} players, ${teamEntries.length} teams)`
    );
    console.log(`Real Photoshoot Portraits:  ${realPhotos.length}`);
    console.log(`Players without validated portraits: ${playerEntries.length - realPhotos.length}`);
    console.log(`Unresolved assets: ${plan.unresolved.length}`);
    for (const { name, reason } of plan.unresolved) console.log(`  • ${name}: ${reason}`);
    console.log(`Manifest SHA-256 Digest:    ${digest}`);
    console.log('============================================================\n');

    if (isDryRun) {
      const manifestPath = values.manifest || '/tmp/euroleague-preview-manifest.json';
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
      console.log(`[DRY-RUN] Manifest saved to: ${manifestPath}`);
      console.log(`[DRY-RUN] Zero database changes were written.\n`);
      return;
    }

    if (isApply) {
      console.log('🚀 Applying changes to PostgreSQL database in an atomic transaction...');
      const result = await applyManifest(db, manifest, digest);
      console.log('\n✅ TRANSACTION COMMITTED SUCCESSFULLY!');
      console.log(`   Updated official portraits: ${result.updatedPortraits}`);
      console.log(`   Updated official crests:    ${result.updatedCrests}\n`);
    }
  } finally {
    db.release();
    await pool.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Synchronization failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
