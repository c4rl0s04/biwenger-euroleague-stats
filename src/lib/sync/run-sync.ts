import { SyncManager, type SyncMode, type SyncRunResult, type SyncRuntime } from './manager';
import { selectPipeline } from './pipeline';

export interface SyncRequest {
  mode: SyncMode;
  step?: string;
  forceGame?: number;
  forceRound?: number;
  season?: string;
  previewPlayerMappings?: true;
}

export async function runSync(request: SyncRequest, runtime: SyncRuntime): Promise<SyncRunResult> {
  if (
    request.forceGame !== undefined &&
    (request.step !== 'euroleague-games' ||
      !Number.isSafeInteger(request.forceGame) ||
      request.forceGame <= 0)
  ) {
    throw new Error('A forced game requires a positive game code and the euroleague-games step.');
  }
  if (
    request.forceRound !== undefined &&
    (request.step !== 'biwenger-lineups' ||
      !Number.isSafeInteger(request.forceRound) ||
      request.forceRound <= 0)
  ) {
    throw new Error(
      'A forced round requires a positive canonical round ID and the biwenger-lineups step.'
    );
  }
  const steps = selectPipeline(request.mode, request.step);
  if (request.previewPlayerMappings && request.step !== 'euroleague-master-data') {
    throw new Error('Player mapping preview requires the master-data step.');
  }
  const manager = new SyncManager({ ...request, seasonId: request.season, runtime });
  steps.forEach((step) => manager.addStep(step));
  return manager.run();
}
