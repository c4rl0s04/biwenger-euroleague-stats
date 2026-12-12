import { collectionSchema, manifestSchema, SEASON, type Manifest } from '../types';

export function prepareCollection(raw: string) {
  return collectionSchema.parse(JSON.parse(raw));
}

export function prepareManifest(
  collectedAt: string,
  target: string,
  entries: Manifest['entries'],
  unresolved: Manifest['unresolved']
) {
  return manifestSchema.parse({
    version: 1,
    season: SEASON,
    collectedAt,
    target,
    entries,
    unresolved,
  });
}
