import type { PoolClient } from 'pg';
import { prepareOfficialMappingMutations } from '../../../src/lib/db/mutations/official/mappings';
import { hash, type Manifest } from '../types';
import { savedImage } from './compare';
import { snapshot } from './retrieve';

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
