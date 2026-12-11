import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import dotenv from 'dotenv';
import { createCliPool } from '../../src/lib/db/cli';
import { hash, SEASON, DEFAULT_COLLECTION_PATH, type Manifest } from './types';
import { applyManifest } from './import/apply';
import { preview } from './import/compare';
import { prepareCollection, prepareManifest } from './import/prepare';
import { readCollection, retrieveValidatedImage, snapshot } from './import/retrieve';

export { applyManifest, preview, snapshot };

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

  const collection = prepareCollection(await readCollection(values.input!));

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
    const entries: Manifest['entries'] = [];
    for (const entry of plan.entries) {
      if (entry.url) {
        try {
          const validated = await retrieveValidatedImage(entry.url, entry.kind);
          entries.push({ ...entry, ...validated });
        } catch {
          if (entry.kind === 'team')
            console.warn(
              `Team logo validation failed for ${entry.name}; preserving existing logo.`
            );
          plan.unresolved.push({ name: entry.name, reason: 'Image download or validation failed' });
          entries.push({ ...entry, url: null, validation: null });
        }
      } else {
        entries.push({ ...entry, validation: null });
      }
    }

    const manifest = prepareManifest(
      collection.collectedAt,
      state.target,
      entries,
      plan.unresolved
    );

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
