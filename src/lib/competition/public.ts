export * from './logic/standings';
export * from './logic/match-scores';
export * from './logic/ideal-lineup';
export * from './logic/efficiency';
export * from './logic/player-form';
export * from './presentation/colors';
export * from './presentation/teamColors';
export * from './presentation/courtPositions';
export * from './presentation/format';

export { deriveRoundLifecycle, type RoundLifecycle } from './logic/round-lifecycle';
export { getManagerTextColor } from './presentation/identity-color';
export { classifyGames, closestOfficialGame, resolveOfficialGame } from './logic/game-resolution';
