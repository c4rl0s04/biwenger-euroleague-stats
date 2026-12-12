import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SYNC_STEP_IDS } from '../pipeline';

describe('sync module phases', () => {
  it.each(SYNC_STEP_IDS)('%s keeps pure decisions outside the writer', (step) => {
    const readPhase = (name: string) =>
      readFileSync(new URL(`../modules/${step}/${name}.ts`, import.meta.url), 'utf8');
    for (const phase of ['index', 'retrieve', 'prepare', 'compare', 'apply']) {
      expect(readPhase(phase)).toContain('export');
    }
    for (const phase of ['prepare', 'compare']) {
      const content = readPhase(phase);
      expect(content).not.toMatch(/\.query\(|\bfetch\(|\binTransaction\(/);
    }
  });
});
