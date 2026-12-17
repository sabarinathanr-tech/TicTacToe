import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';

let supabaseAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!supabaseAdminClient) {
    if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured');
    }
    supabaseAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabaseAdminClient;
}

export interface PlayerSessionProfile {
  userId: string;
  username: string;
  avatarUrl: string | null;
  goldBalance: number;
  xp: number;
  ratings: Record<string, number>;
  equippedTheme: Record<string, string>;
}

export const DEFAULT_THEME_TOKENS: Record<string, string> = {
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

export async function loadPlayerSessionProfile(userId: string): Promise<PlayerSessionProfile> {
  const admin = getSupabaseAdmin();

  const [profileRes, ratingsRes, inventoryRes] = await Promise.all([
    admin
      .from('profiles')
      .select('id, username, avatar_url, gold_balance, xp')
      .eq('id', userId)
      .maybeSingle(),
    admin
      .from('game_ratings')
      .select('game_slug, elo_rating')
      .eq('user_id', userId),
    admin
      .from('user_inventory')
      .select('is_equipped, store_items(item_type, theme_tokens)')
      .eq('user_id', userId)
      .eq('is_equipped', true),
  ]);

  const ratings: Record<string, number> = {};
  if (ratingsRes.data) {
    for (const row of ratingsRes.data) {
      ratings[row.game_slug] = row.elo_rating;
    }
  }

  let equippedTheme = { ...DEFAULT_THEME_TOKENS };
  if (inventoryRes.data) {
    for (const row of inventoryRes.data) {
      const storeItem = Array.isArray(row.store_items) ? row.store_items[0] : row.store_items;
      if (storeItem && storeItem.theme_tokens && typeof storeItem.theme_tokens === 'object') {
        equippedTheme = {
          ...equippedTheme,
          ...(storeItem.theme_tokens as Record<string, string>),
        };
      }
    }
  }

  return {
    userId,
    username: profileRes.data?.username || `Challenger_${userId.slice(0, 6).toUpperCase()}`,
    avatarUrl: profileRes.data?.avatar_url || null,
    goldBalance: profileRes.data?.gold_balance ?? 100,
    xp: profileRes.data?.xp ?? 0,
    ratings,
    equippedTheme,
  };
}
