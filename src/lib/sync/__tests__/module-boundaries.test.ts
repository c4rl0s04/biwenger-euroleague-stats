import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SYNC_STEP_IDS } from '../pipeline';

function readSource(path: string) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

describe('sync module phases', () => {
  it.each(SYNC_STEP_IDS)('%s keeps pure decisions outside the writer', (step) => {
    const local = (phase: string) => readSource(`../modules/${step}/${phase}.ts`);
    const index = local('index');
    const shared = step === 'biwenger-squads';
    const compare = shared
      ? readSource('../../../features/ownership/server/policy.ts')
      : local('compare');
    const apply = shared
      ? readSource('../../../features/ownership/server/repositories/publication.ts')
      : local('apply');
    const prepare = local('prepare');

    for (const phase of [index, local('retrieve'), prepare, compare, apply]) {
      expect(phase).toContain('export');
    }
    for (const decision of [prepare, compare]) {
      expect(decision).not.toMatch(/\.query\(|\bfetch\(|\binTransaction\(/);
    }
    if (shared) {
      expect(index).toContain("from '@/features/ownership/server'");
      expect(index).toMatch(/\bcompareOwnership\(/);
      expect(index).toMatch(/\bpublishRoster\(/);
      expect(compare).toMatch(/export function compareOwnership\(/);
      expect(apply).toMatch(/export async function publishRoster\(/);
      expect(apply).not.toContain('lib/sync');
    }
  });
});
