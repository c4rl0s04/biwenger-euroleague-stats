import type { SyncManager } from '../../manager';
import { syncOfficialPostseason } from './service';

/** Stores official game phases and postseason scores for the playoff bracket. */
export async function run(manager: SyncManager) {
  manager.log('Syncing official EuroLeague phases and postseason scores');
  const counts = await syncOfficialPostseason(manager);
  return {
    summary: `Official schedule phases stored; ${counts.scored} postseason score(s) filled.`,
    status: counts.conflicts
      ? ('conflict' as const)
      : counts.unavailable
        ? ('pending' as const)
        : counts.changed || counts.scored
          ? ('updated' as const)
          : ('unchanged' as const),
    counts,
  };
}
