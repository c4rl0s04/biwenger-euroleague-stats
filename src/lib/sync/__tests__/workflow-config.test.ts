import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const workflow = (filename: string) =>
  readFileSync(join(process.cwd(), '.github', 'workflows', filename), 'utf8');

const callers = [
  { file: 'sync.yml', mode: 'routine', timeout: 60, schedule: '0 */6 * * *' },
  { file: 'sync-live.yml', mode: 'live', timeout: 5, schedule: '*/5 16-22 * * 2-5' },
  { file: 'sync-bootstrap.yml', mode: 'bootstrap', timeout: 45, schedule: null },
] as const;

const providerSecrets = [
  'POSTGRES_HOST',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
  'BIWENGER_TOKEN',
  'BIWENGER_LEAGUE_ID',
  'BIWENGER_USER_ID',
];

describe('data sync workflows', () => {
  it.each(callers)(
    '$file delegates $mode with its own trigger and timeout',
    ({ file, mode, timeout, schedule }) => {
      const source = workflow(file);
      expect(source).toContain('uses: ./.github/workflows/sync-data-job.yml');
      expect(source).toContain(`mode: ${mode}`);
      expect(source).toContain(`timeout_minutes: ${timeout}`);
      expect(source).toContain('workflow_dispatch:');
      if (schedule) {
        expect(source).toContain(`cron: '${schedule}'`);
        expect(source).toMatch(/SENTRY_DSN: .*secrets\.SENTRY_DSN/);
      } else {
        expect(source).not.toContain('schedule:');
        expect(source).not.toContain('SENTRY_DSN:');
        expect(source).toContain('contents: read');
      }
      for (const key of providerSecrets) {
        expect(source).toMatch(new RegExp(`${key}: .*secrets[.]${key}`));
      }
      expect(source).not.toContain('POSTGRES_PORT:');
      expect(source).not.toContain('secrets: inherit');
    }
  );

  it('uses the canonical season bindings and preflight for each mode', () => {
    const shared = workflow('sync-data-job.yml');
    expect(shared).toContain('workflow_call:');
    expect(shared).not.toContain('workflow_dispatch:');
    expect(shared).not.toContain('schedule:');
    expect(shared).toContain("POSTGRES_PORT: '5432'");
    expect(shared).not.toContain('secrets.POSTGRES_PORT');
    for (const key of [
      'SEASON_ID',
      'SEASON_NAME',
      'EUROLEAGUE_SEASON_CODE',
      'LEAGUE_START_DATE',
      'SEASON_AWARE_READS_CONFIRMED',
      'BIWENGER_API_VERSION_FALLBACK',
    ]) {
      expect(shared).toMatch(new RegExp(`${key}: .*vars[.]${key}`));
    }
    expect(shared).not.toContain('E2025');
    expect(shared).not.toContain('SYNC_SEASON_ID');
    expect(shared).toContain('routine|bootstrap) npm run sync:preflight ;;');
    expect(shared).toContain('live) npm run sync:preflight -- --skip-provider-probes ;;');
    expect(shared).toContain('npm run sync -- "--mode=$SYNC_MODE"');
  });
});

describe('EuroLeague website sync workflow', () => {
  it('collects a fresh roster for scheduled runs and only commits for manual collection', () => {
    const source = workflow('sync-euroleague.yml');
    expect(source).toContain("cron: '17 2 * * *'");
    expect(source).toContain("github.event_name == 'schedule' && 'collect-and-apply'");
    expect(source).toContain('--output "$RUNNER_TEMP/euroleague-rosters.json"');
    expect(source).toContain('--input "$RUNNER_TEMP/euroleague-rosters.json"');
    expect(source).toMatch(
      /Commit updated roster collection[^\n]*\n\s+if: inputs.mode == 'collect-and-apply'/
    );
  });
});
