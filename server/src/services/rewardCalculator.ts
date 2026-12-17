import { SupabaseClient } from '@supabase/supabase-js';
import { BotDifficulty } from '../engine/types';
import { getSupabaseAdmin } from './supabase';

export type MatchMode = 'ranked' | 'custom' | 'bot';

export interface RewardCalculationInput {
  mode: MatchMode;
  botDifficulty?: BotDifficulty;
  playerElo: number;
  opponentElo: number;
  result: 'win' | 'loss' | 'draw' | 'forfeit_win' | 'forfeit_loss' | 'abandoned';
  avgTurnTimeMs: number;
  movesPlayed: number;
  minMovesForWin: number;
  dailyCustomGoldUsed: number;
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

const BASE_GOLD = 40;
const ELO_K_FACTOR = 32;
const DAILY_CUSTOM_GOLD_CAP = 300;

export function getBotVirtualElo(difficulty: BotDifficulty = 'medium'): number {
  switch (difficulty) {
    case 'easy':
      return 800;
    case 'medium':
      return 1100;
    case 'hard':
      return 1450;
  }
}

export function getModeMultiplier(mode: MatchMode, botDifficulty: BotDifficulty = 'medium'): number {
  if (mode === 'ranked') return 1.5;
  if (mode === 'custom') return 0.8;
  switch (botDifficulty) {
    case 'easy':
      return 0.3;
    case 'medium':
      return 0.6;
    case 'hard':
      return 1.0;
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function calculateRewards(input: RewardCalculationInput): RewardBreakdown {
  const expectedScore = 1 / (1 + Math.pow(10, (input.opponentElo - input.playerElo) / 400));
  const opponentFactor = Number(clamp(1 + (1 - expectedScore), 1.1, 1.9).toFixed(4));
  const modeMultiplier = getModeMultiplier(input.mode, input.botDifficulty);

  const clampedTurnTime = clamp(input.avgTurnTimeMs || 10000, 1500, 20000);
  const turnSpeedPart = clamp(0.18 * (1 - (clampedTurnTime - 2500) / 17500), 0, 0.18);
  const efficiencyPart =
    input.result === 'win'
      ? clamp(0.12 * (input.minMovesForWin / Math.max(input.minMovesForWin, input.movesPlayed)), 0, 0.12)
      : 0;
  const speedBonus = Number(Math.min(0.3, turnSpeedPart + efficiencyPart).toFixed(4));

  let completionRate = 1.0;
  if (input.result === 'forfeit_win') {
    completionRate =
      input.movesPlayed <= 0
        ? 0
        : Number(Math.min(1.0, 0.75 * (input.movesPlayed / input.minMovesForWin)).toFixed(4));
  } else if (input.result === 'forfeit_loss' || input.result === 'abandoned') {
    completionRate = 0;
  }

  // Elo delta (Ranked only, K-factor = 32)
  let eloDelta = 0;
  if (input.mode === 'ranked' && input.result !== 'abandoned') {
    let actualScore = 0;
    if (input.result === 'win' || input.result === 'forfeit_win') actualScore = 1;
    else if (input.result === 'draw') actualScore = 0.5;
    eloDelta = Math.round(ELO_K_FACTOR * (actualScore - expectedScore));
    if (input.result === 'forfeit_loss' && eloDelta > -8) {
      eloDelta = -8;
    }
  }

  let drawFactor = 1.0;
  let rawGold = 0;
  let baseXp = 0;

  if (input.result === 'win') {
    rawGold = Math.floor(BASE_GOLD * modeMultiplier * opponentFactor * (1 + speedBonus) * completionRate);
    baseXp = 40;
  } else if (input.result === 'forfeit_win') {
    rawGold = Math.floor(BASE_GOLD * modeMultiplier * opponentFactor * (1 + speedBonus) * completionRate);
    baseXp = input.movesPlayed > 0 ? 20 : 0;
  } else if (input.result === 'draw') {
    drawFactor = input.mode === 'ranked' ? 0.35 : 0.15;
    rawGold = Math.floor(BASE_GOLD * modeMultiplier * opponentFactor * drawFactor);
    baseXp = 20;
  } else if (input.result === 'loss') {
    rawGold = 0;
    baseXp = 12;
  } else {
    rawGold = 0;
    baseXp = 0;
  }

  const xpDelta = Math.floor(baseXp * Math.max(0.5, modeMultiplier));

  let totalGold = rawGold;
  let dailyCustomCapApplied = false;

  if (input.mode === 'custom' && totalGold > 0) {
    const remainingCap = Math.max(0, DAILY_CUSTOM_GOLD_CAP - input.dailyCustomGoldUsed);
    if (totalGold > remainingCap) {
      totalGold = remainingCap;
      dailyCustomCapApplied = true;
    }
  }

  return {
    baseGold: BASE_GOLD,
    modeMultiplier,
    opponentFactor,
    speedBonus,
    completionRate,
    drawFactor,
    rawGold,
    totalGold,
    xpDelta,
    dailyCustomCapApplied,
    eloDelta,
  };
}

export interface PersistMatchOutcomeParams {
  userId: string;
  matchId: string;
  gameSlug: string;
  mode: MatchMode;
  botDifficulty?: BotDifficulty;
  opponentElo: number;
  result: 'win' | 'loss' | 'draw' | 'forfeit_win' | 'forfeit_loss' | 'abandoned';
  avgTurnTimeMs: number;
  movesPlayed: number;
  minMovesForWin: number;
}

export interface PersistedPlayerReward {
  breakdown: RewardBreakdown;
  newGoldBalance: number;
  newXp: number;
  newElo: number;
}

interface SettleRpcResult {
  ok: boolean;
  error?: string;
  idempotent?: boolean;
  goldDelta?: number;
  xpDelta?: number;
  eloDelta?: number;
  capApplied?: boolean;
  newGoldBalance?: number;
  newXp?: number;
  newElo?: number;
}

export async function settlePlayerMatchReward(
  params: PersistMatchOutcomeParams,
  adminClient?: SupabaseClient
): Promise<PersistedPlayerReward> {
  const admin = adminClient ?? getSupabaseAdmin();

  const { data: ratingRow, error: ratingErr } = await admin
    .from('game_ratings')
    .select('elo_rating')
    .eq('user_id', params.userId)
    .eq('game_slug', params.gameSlug)
    .maybeSingle();

  if (ratingErr) {
    throw new Error(`Failed to fetch rating: ${ratingErr.message}`);
  }

  const currentElo = ratingRow?.elo_rating ?? 1000;

  // Compute raw reward values (daily cap & atomic balance updates happen inside Postgres FOR UPDATE RPC)
  const breakdown = calculateRewards({
    mode: params.mode,
    botDifficulty: params.botDifficulty,
    playerElo: currentElo,
    opponentElo: params.opponentElo,
    result: params.result,
    avgTurnTimeMs: params.avgTurnTimeMs,
    movesPlayed: params.movesPlayed,
    minMovesForWin: params.minMovesForWin,
    dailyCustomGoldUsed: 0,
  });

  const isCompleted = params.result !== 'forfeit_loss' && params.result !== 'abandoned';

  const { data: rpcData, error: rpcError } = await admin.rpc('settle_match_reward', {
    p_user_id: params.userId,
    p_match_id: params.matchId,
    p_game_slug: params.gameSlug,
    p_mode: params.mode,
    p_result: params.result,
    p_raw_gold: breakdown.rawGold,
    p_xp_delta: breakdown.xpDelta,
    p_elo_delta: breakdown.eloDelta,
    p_is_completed: isCompleted,
  });

  if (rpcError) {
    throw new Error(`settle_match_reward RPC failed: ${rpcError.message}`);
  }

  const settled = rpcData as SettleRpcResult | null;
  if (!settled?.ok) {
    throw new Error(settled?.error || 'Match reward settlement rejected');
  }

  const finalBreakdown: RewardBreakdown = {
    ...breakdown,
    totalGold: settled.goldDelta ?? breakdown.totalGold,
    xpDelta: settled.xpDelta ?? breakdown.xpDelta,
    eloDelta: settled.eloDelta ?? breakdown.eloDelta,
    dailyCustomCapApplied: Boolean(settled.capApplied),
  };

  return {
    breakdown: finalBreakdown,
    newGoldBalance: settled.newGoldBalance ?? 100,
    newXp: settled.newXp ?? 0,
    newElo: settled.newElo ?? currentElo,
  };
}
