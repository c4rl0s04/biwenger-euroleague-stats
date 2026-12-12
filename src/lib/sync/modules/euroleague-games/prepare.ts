import { checksumPayload } from './checksum';
import type { retrieveGame } from './retrieve';

export function prepareGame(received: Awaited<ReturnType<typeof retrieveGame>>) {
  const { report, metadata, boxscore, playByPlay, shots } = received;
  if (!report && !metadata && boxscore.length === 0) return null;
  const finalized = Boolean(
    report?.isPlayed &&
    report.homeScore != null &&
    report.awayScore != null &&
    !metadata?.isLive &&
    boxscore.length > 0
  );
  return {
    ...received,
    finalized,
    checksum:
      !finalized || playByPlay === null || shots === null ? null : checksumPayload(received),
  };
}
