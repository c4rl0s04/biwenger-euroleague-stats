import * as dotenv from 'dotenv';
import * as path from 'path';
import { fileURLToPath } from 'node:url';
import type { SyncRequest } from './run-sync';

type SyncCliOptions = SyncRequest;

export function parseSyncArgs(args: string[]): SyncCliOptions {
  let mode: SyncCliOptions['mode'] = 'routine';
  let step: string | undefined;
  let forceGame: number | undefined;
  let forceRound: number | undefined;
  let season: string | undefined;
  let previewPlayerMappings: true | undefined;

  for (const argument of args) {
    if (argument === '--preview-player-mappings') {
      previewPlayerMappings = true;
      continue;
    }
    if (argument.startsWith('--mode=')) {
      const value = argument.slice('--mode='.length);
      if (!['routine', 'bootstrap', 'live'].includes(value)) {
        throw new Error(`Invalid sync mode "${value}". Use routine, bootstrap or live.`);
      }
      mode = value as SyncCliOptions['mode'];
      continue;
    }
    if (argument.startsWith('--step=')) {
      step = argument.slice('--step='.length);
      if (!step) throw new Error('--step requires a descriptive step id.');
      continue;
    }
    if (argument.startsWith('--season=')) {
      season = argument.slice('--season='.length);
      if (!season) throw new Error('--season requires a season id (e.g. 2026-27).');
      continue;
    }
    if (argument.startsWith('--force-round=')) {
      forceRound = Number(argument.slice('--force-round='.length));
      if (!Number.isSafeInteger(forceRound) || forceRound <= 0)
        throw new Error('--force-round must be a positive canonical round ID.');
      continue;
    }
    if (argument.startsWith('--force-game=')) {
      forceGame = Number(argument.slice('--force-game='.length));
      if (!Number.isInteger(forceGame) || forceGame <= 0) {
        throw new Error('--force-game must be a positive integer.');
      }
      continue;
    }
    throw new Error(`Unknown sync argument: ${argument}`);
  }

  if (forceGame !== undefined && step !== 'euroleague-games') {
    throw new Error('--force-game requires --step=euroleague-games.');
  }
  if (forceRound !== undefined && step !== 'biwenger-lineups')
    throw new Error('--force-round requires --step=biwenger-lineups.');
  if (previewPlayerMappings && (step !== 'euroleague-master-data' || mode === 'live')) {
    throw new Error(
      '--preview-player-mappings requires --step=euroleague-master-data in routine or bootstrap mode.'
    );
  }
  return {
    mode,
    step,
    forceGame,
    season,
    ...(forceRound !== undefined ? { forceRound } : {}),
    ...(previewPlayerMappings ? { previewPlayerMappings } : {}),
  };
}

export async function syncData(args = process.argv.slice(2)): Promise<number> {
  const options = parseSyncArgs(args);
  dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
  dotenv.config();
  const [{ CONFIG }, { createCliPool }, { runSync }, { createEuroleagueClient }] =
    await Promise.all([
      import('../config'),
      import('../db/cli'),
      import('./run-sync'),
      import('../api/euroleague/runtime'),
    ]);

  if (!options.previewPlayerMappings && !process.env.BIWENGER_TOKEN && !CONFIG.API.TOKEN) {
    throw new Error('BIWENGER_TOKEN is required.');
  }

  const db = createCliPool();
  try {
    const result = await runSync(options, { db, euroleague: createEuroleagueClient() });
    if (result.status === 'lock_unavailable') return options.previewPlayerMappings ? 1 : 75;
    if (result.status === 'incomplete') return 2;
    return result.status === 'failed' ? 1 : 0;
  } finally {
    await db.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void import('../observability/sync-sentry').then(async ({ runSyncCli }) => {
    process.exit(await runSyncCli(syncData, 'fatal-unhandled', 'Synchronization failed:'));
  });
}
