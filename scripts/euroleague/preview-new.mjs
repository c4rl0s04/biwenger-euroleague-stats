import { readFile } from 'node:fs/promises';
import { DEFAULT_COLLECTION_PATH, collectionSchema } from './types.ts';
import { validateImage } from './validate.ts';

async function portraits(path) {
  const collection = collectionSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  return collection.assets.filter((asset) => asset.kind === 'player' && asset.url);
}

const saved = await portraits(DEFAULT_COLLECTION_PATH);
const known = new Set(saved.map(({ url }) => new URL(url).pathname));
const fresh = await portraits(process.argv[2]);
const candidates = fresh.filter(({ url }) => !known.has(new URL(url).pathname));
console.log({ saved: saved.length, collected: fresh.length, newPaths: candidates.length });
let validated = 0;
for (const { code, url } of candidates) {
  try {
    const dimensions = await validateImage(url);
    console.log({ code, ...dimensions });
    validated++;
  } catch {
    console.warn('Invalid portrait', code);
  }
}
console.log({ validated });
