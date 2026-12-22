import { BotDifficulty, MatchOutcome, PlayerIndex } from '../engine/types';

export type ThemeTokens = Record<string, string>;

/** Returns true if a hex color has low relative luminance (dark background). */
export function isDarkColor(color: string | undefined): boolean {
  if (!color || color === 'transparent') return false;
  const hex = color.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.35;
}

/** Ensures piece colors (like light cream O) stay legible on light UI cards. */
export function getReadableOnLight(color: string | undefined, fallback: string): string {
  if (!color || color === 'transparent') return fallback;
  const hex = color.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return color;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.72 ? fallback : color;
}

export const DEFAULT_THEME_TOKENS: ThemeTokens = {
  '--board-bg': 'transparent',
  '--grid-line': '#14b8a6',
  '--cell-bg': 'transparent',
  '--cell-hover': 'rgba(20, 184, 166, 0.09)',
  '--cell-border': '#14b8a6',
  '--x-color': '#0d9488',
  '--o-color': '#f97316',
  '--accent-glow': 'rgba(13, 148, 136, 0.14)',
  '--overlay-bg': 'rgba(250, 248, 245, 0.90)',
};

export interface Profile {
  id: string;
  username: string;
  avatar_url: string | null;
  gold_balance: number;
  xp: number;
  matches_played: number;
  matches_completed: number;
  created_at: string;
}

export interface GameRating {
  user_id: string;
  game_slug: string;
  elo_rating: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface StoreItem {
  id: string;
  game_slug: string | null;
  item_type: 'board_theme' | 'piece_skin';
  name: string;
  description: string;
  price_gold: number;
  theme_tokens: ThemeTokens;
}

export interface InventoryItem {
  user_id: string;
  item_id: string;
  is_equipped: boolean;
  unlocked_at: string;
}

export interface LeaderboardEntry {
  user_id: string;
  game_slug: string;
  elo_rating: number;
  wins: number;
  losses: number;
  draws: number;
  username: string;
  avatar_url: string | null;
  xp?: number;
  matches_played: number;
  matches_completed: number;
}

export type MatchMode = 'ranked' | 'custom' | 'bot';

export interface MatchPlayerInfo {
  userId: string;
  username: string;
  avatarUrl: string | null;
  elo: number;
  isBot: boolean;
  connected: boolean;
  themeTokens: ThemeTokens;
}

export interface MoveRecord {
  moveNumber: number;
  playerIndex: PlayerIndex;
  move: unknown;
  elapsedMs: number;
}

export interface MatchSnapshot {
  matchId: string;
  gameSlug: string;
  mode: MatchMode;
  botDifficulty?: BotDifficulty;
  state: unknown;
  players: MatchPlayerInfo[];
  myPlayerIndex: PlayerIndex;
  turnDeadline: number;
  serverTime?: number;
  isPaused: boolean;
  moveHistory: MoveRecord[];
  isLocalOffline?: boolean;
}

export interface RewardBreakdown {
  baseGold: number;
  modeMultiplier: number;
  opponentFactor: number;
  speedBonus: number;
  completionRate: number;
  drawFactor: number;
  rawGold: number;
  totalGold: number;
  xpDelta: number;
  dailyCustomCapApplied: boolean;
  eloDelta: number;
}

export interface PersistedPlayerReward {
  breakdown: RewardBreakdown;
  newGoldBalance: number;
  newXp: number;
  newElo: number;
}

export interface MatchEndedPayload {
  matchId: string;
  state: unknown;
  outcome: MatchOutcome;
  endReason: 'completed' | 'forfeit' | 'turn_timeout' | 'disconnect_timeout' | 'abandoned';
  moveHistory: MoveRecord[];
  rewards: Record<string, PersistedPlayerReward>;
}

export type ConnectionState = 'online' | 'waking' | 'offline';

export function getLevelFromXp(xp: number): { level: number; currentLevelXp: number; nextLevelXp: number } {
  const safeXp = Math.max(0, xp || 0);
  const level = Math.floor(Math.sqrt(safeXp / 100)) + 1;
  const currentFloor = Math.pow(level - 1, 2) * 100;
  const nextCeiling = Math.pow(level, 2) * 100;
  return {
    level,
    currentLevelXp: safeXp - currentFloor,
    nextLevelXp: nextCeiling - currentFloor,
  };
}
