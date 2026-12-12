import type { SyncMode, SyncStepDefinition } from './manager';
import { run as syncBiwengerBoard } from './modules/biwenger-board';
import { run as syncBiwengerPriceHistory } from './modules/biwenger-price-history';
import { run as syncBiwengerCatalog } from './modules/biwenger-catalog';
import { run as syncBiwengerFantasyPoints } from './modules/biwenger-fantasy-points';
import { run as syncBiwengerLineups } from './modules/biwenger-lineups';
import { run as syncBiwengerMarket } from './modules/biwenger-market';
import { run as syncBiwengerSquads } from './modules/biwenger-squads';
import { run as syncBiwengerTournaments } from './modules/biwenger-tournaments';
import { run as syncBiwengerUsers } from './modules/biwenger-users';
import { run as syncEuroleagueGames } from './modules/euroleague-games';
import { run as syncEuroleagueMasterData } from './modules/euroleague-master-data';
import { run as syncEuroleaguePostseason } from './modules/euroleague-postseason';
import { run as syncInitialSquads } from './modules/initial-squads';
import { run as syncMatches } from './modules/match-linking';
import { run as syncUserColors } from './modules/user-colors';

export const SYNC_STEP_IDS = [
  'biwenger-catalog',
  'biwenger-price-history',
  'euroleague-master-data',
  'euroleague-postseason',
  'match-linking',
  'biwenger-users',
  'euroleague-games',
  'biwenger-fantasy-points',
  'biwenger-lineups',
  'biwenger-board',
  'biwenger-squads',
  'biwenger-market',
  'biwenger-tournaments',
  'initial-squads',
  'user-colors',
] as const;

export type SyncStepId = (typeof SYNC_STEP_IDS)[number];

export const PIPELINE: readonly SyncStepDefinition[] = [
  {
    id: 'biwenger-catalog',
    title: 'Fantasy player, team and round catalogue',
    source: 'biwenger',
    writes: [
      'players:identity',
      'players:biography',
      'teams',
      'team_seasons',
      'player_seasons:catalogue',
    ],
    modes: ['routine', 'bootstrap'],
    dependencies: [],
    run: syncBiwengerCatalog,
  },
  {
    id: 'biwenger-price-history',
    title: 'Authoritative daily player prices',
    source: 'biwenger',
    writes: ['market_values', 'sync_meta:biwenger-price-history', 'players:biography'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog'],
    persistedRequirements: { 'biwenger-catalog': 'fantasy_players' },
    run: syncBiwengerPriceHistory,
  },
  {
    id: 'euroleague-master-data',
    title: 'Official calendar, standings and season mappings',
    source: 'euroleague',
    writes: [
      'official_team_standings',
      'official_team_mappings',
      'official_player_mappings',
      'matches:schedule',
    ],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog'],
    // A standalone run can seed official profiles while fantasy identities are pending.
    persistedRequirements: { 'biwenger-catalog': 'optional' },
    run: syncEuroleagueMasterData,
  },
  {
    id: 'euroleague-postseason',
    title: 'Official game phases and postseason scores',
    source: 'euroleague',
    writes: ['official_schedule_games'],
    modes: ['routine', 'bootstrap', 'live'],
    dependencies: ['euroleague-master-data'],
    persistedRequirements: { 'euroleague-master-data': 'provider_fallback' },
    run: syncEuroleaguePostseason,
  },
  {
    id: 'match-linking',
    title: 'Fantasy rounds linked to the official calendar',
    source: 'biwenger+database',
    writes: ['matches:fantasy_link', 'matches:schedule_initialization'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog', 'euroleague-master-data'],
    persistedRequirements: {
      'euroleague-master-data': 'official_teams',
      'biwenger-catalog': 'provider_fallback',
    },
    run: syncMatches,
  },
  {
    id: 'biwenger-users',
    title: 'Fantasy league users',
    source: 'biwenger',
    writes: ['users', 'user_seasons'],
    modes: ['routine', 'bootstrap'],
    dependencies: [],
    run: syncBiwengerUsers,
  },
  {
    id: 'euroleague-games',
    title: 'Official scores, boxscores, play-by-play and shots',
    source: 'euroleague',
    writes: [
      'matches:sporting',
      'matches:schedule_fallback',
      'player_round_stats:sporting',
      'official_play_by_play',
      'official_shots',
      'official_player_mappings:delegated_identity',
    ],
    modes: ['routine', 'bootstrap', 'live'],
    dependencies: ['match-linking'],
    persistedRequirements: { 'match-linking': 'linked_games' },
    run: syncEuroleagueGames,
  },
  {
    id: 'biwenger-fantasy-points',
    title: 'Authoritative fantasy points',
    source: 'biwenger',
    writes: ['player_round_stats:fantasy_points'],
    modes: ['routine', 'bootstrap', 'live'],
    dependencies: ['match-linking'],
    persistedRequirements: { 'match-linking': 'linked_games' },
    run: syncBiwengerFantasyPoints,
  },
  {
    id: 'biwenger-lineups',
    title: 'Manager lineups and round results',
    source: 'biwenger',
    writes: [
      'lineups',
      'user_rounds',
      'users:delegated_membership',
      'player_seasons:delegated_identity',
    ],
    modes: ['routine', 'bootstrap', 'live'],
    dependencies: ['biwenger-users', 'match-linking'],
    persistedRequirements: {
      'biwenger-users': 'module_validates',
      'match-linking': 'provider_fallback',
    },
    run: syncBiwengerLineups,
  },
  {
    id: 'biwenger-board',
    title: 'Transfers, bids, finances and prediction pools',
    source: 'biwenger',
    writes: ['fichajes', 'transfer_bids', 'finances', 'porras'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog', 'biwenger-users'],
    persistedRequirements: {
      'biwenger-users': 'active_managers',
      'biwenger-catalog': 'provider_fallback',
    },
    run: syncBiwengerBoard,
  },
  {
    id: 'biwenger-squads',
    title: 'Current fantasy ownership',
    source: 'biwenger',
    writes: ['player_seasons:owner_id'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog', 'biwenger-users'],
    persistedRequirements: {
      'biwenger-users': 'active_managers',
      'biwenger-catalog': 'fantasy_players',
    },
    run: syncBiwengerSquads,
  },
  {
    id: 'biwenger-market',
    title: 'Current fantasy market snapshot',
    source: 'biwenger',
    writes: ['market_listings'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-catalog', 'biwenger-users'],
    persistedRequirements: {
      'biwenger-catalog': 'fantasy_players',
      'biwenger-users': 'module_validates',
    },
    run: syncBiwengerMarket,
  },
  {
    id: 'biwenger-tournaments',
    title: 'Fantasy tournaments',
    source: 'biwenger',
    writes: ['tournaments', 'tournament_phases', 'tournament_fixtures', 'tournament_standings'],
    modes: ['routine', 'bootstrap'],
    dependencies: ['biwenger-users'],
    persistedRequirements: { 'biwenger-users': 'module_validates' },
    run: syncBiwengerTournaments,
  },
  {
    id: 'initial-squads',
    title: 'Initial squads derived from transfer history',
    source: 'database',
    writes: ['initial_squads', 'sync_meta:initial-squad-coverage'],
    modes: ['bootstrap'],
    dependencies: ['biwenger-board', 'biwenger-squads', 'biwenger-price-history'],
    persistedRequirements: {
      'biwenger-board': 'module_validates',
      'biwenger-squads': 'module_validates',
      'biwenger-price-history': 'module_validates',
    },
    run: syncInitialSquads,
  },
  {
    id: 'user-colors',
    title: 'Deterministic season user colors',
    source: 'database',
    writes: ['user_seasons:color_index'],
    modes: ['bootstrap'],
    dependencies: ['biwenger-users'],
    persistedRequirements: { 'biwenger-users': 'module_validates' },
    run: syncUserColors,
  },
];

export function validatePipeline(steps: readonly SyncStepDefinition[] = PIPELINE): void {
  const ids = new Set<string>();
  for (const step of steps) {
    if (ids.has(step.id)) throw new Error(`Duplicate sync step id: ${step.id}`);
    for (const dependency of step.dependencies) {
      if (!ids.has(dependency)) {
        throw new Error(`Step ${step.id} has missing or out-of-order dependency ${dependency}.`);
      }
    }
    ids.add(step.id);
  }
}

export function selectPipeline(mode: SyncMode, selectedStep?: string): SyncStepDefinition[] {
  validatePipeline();
  if (selectedStep) {
    const step = PIPELINE.find((candidate) => candidate.id === selectedStep);
    if (!step) {
      throw new Error(
        `Unknown sync step "${selectedStep}". Valid steps: ${SYNC_STEP_IDS.join(', ')}.`
      );
    }
    if (!step.modes.includes(mode)) {
      throw new Error(`Step ${selectedStep} is not available in ${mode} mode.`);
    }
    return [step];
  }
  return PIPELINE.filter((step) => step.modes.includes(mode));
}
