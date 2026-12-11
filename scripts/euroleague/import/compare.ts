import type { Asset, Manifest } from '../types';
import type { AssetMappingRow, snapshot } from './retrieve';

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
    if (isPlaceholder || !asset.url) {
      unresolved.push({
        name: asset.name,
        reason: isPlaceholder ? 'Placeholder image' : 'Missing image URL',
      });
    }
    entries.push({ ...asset, code, before, url: isPlaceholder ? null : asset.url });
  }

  return { entries, unresolved };
}

export function savedImage(row: AssetMappingRow, kind: Asset['kind']) {
  const raw = row.raw_payload as { website_image?: { collected_at?: string } } | null;
  return {
    url: kind === 'player' ? row.image_url : row.crest_url,
    provenance: raw?.website_image ?? null,
  };
}
