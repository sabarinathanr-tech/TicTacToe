import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  DEFAULT_THEME_TOKENS,
  GameRating,
  InventoryItem,
  Profile,
  StoreItem,
  ThemeTokens,
} from '../types/platform';

const LOCAL_STORAGE_KEY = 'gridarena_local_state_v2';

interface LocalArcadeState {
  goldBalance: number;
  xp: number;
  matchesPlayed: number;
  matchesCompleted: number;
  unlockedIds: string[];
  equippedId: string;
  ratings: Record<string, { elo: number; wins: number; losses: number; draws: number }>;
}

const DEFAULT_LOCAL_STATE: LocalArcadeState = {
  goldBalance: 100,
  xp: 0,
  matchesPlayed: 0,
  matchesCompleted: 0,
  unlockedIds: ['local-classic-teal'],
  equippedId: 'local-classic-teal',
  ratings: {
    tictactoe: { elo: 1000, wins: 0, losses: 0, draws: 0 },
    'ultimate-ttt': { elo: 1000, wins: 0, losses: 0, draws: 0 },
  },
};

function loadLocalArcadeState(): LocalArcadeState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCAL_STATE;
    const parsed = JSON.parse(raw) as Partial<LocalArcadeState>;
    return {
      goldBalance: typeof parsed.goldBalance === 'number' ? parsed.goldBalance : 100,
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      matchesPlayed: typeof parsed.matchesPlayed === 'number' ? parsed.matchesPlayed : 0,
      matchesCompleted: typeof parsed.matchesCompleted === 'number' ? parsed.matchesCompleted : 0,
      unlockedIds:
        Array.isArray(parsed.unlockedIds) && parsed.unlockedIds.length > 0
          ? parsed.unlockedIds
          : ['local-classic-teal'],
      equippedId: parsed.equippedId || 'local-classic-teal',
      ratings: parsed.ratings || DEFAULT_LOCAL_STATE.ratings,
    };
  } catch {
    return DEFAULT_LOCAL_STATE;
  }
}

function saveLocalArcadeState(next: LocalArcadeState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

const FALLBACK_STORE_ITEMS: StoreItem[] = [
  {
    id: 'local-classic-teal',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Classic Teal',
    description: '',
    price_gold: 0,
    theme_tokens: DEFAULT_THEME_TOKENS,
  },
  {
    id: 'local-ocean-mint',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Ocean Mint',
    description: '',
    price_gold: 80,
    theme_tokens: {
      '--board-bg': '#14bdac',
      '--grid-line': '#0da192',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(13, 161, 146, 0.24)',
      '--cell-border': '#0da192',
      '--x-color': '#475569',
      '--o-color': '#fef3c7',
      '--accent-glow': 'rgba(20, 189, 172, 0.28)',
      '--overlay-bg': 'rgba(20, 189, 172, 0.88)',
    },
  },
  {
    id: 'local-sunset-coral',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Sunset Coral',
    description: '',
    price_gold: 120,
    theme_tokens: {
      '--board-bg': '#fff1eb',
      '--grid-line': '#fb7185',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(251, 113, 133, 0.14)',
      '--cell-border': '#fb7185',
      '--x-color': '#e11d48',
      '--o-color': '#d97706',
      '--accent-glow': 'rgba(251, 113, 133, 0.22)',
      '--overlay-bg': 'rgba(255, 241, 235, 0.90)',
    },
  },
  {
    id: 'local-sakura-blossom',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Sakura Blossom',
    description: '',
    price_gold: 140,
    theme_tokens: {
      '--board-bg': '#fdf2f8',
      '--grid-line': '#f472b6',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(244, 114, 182, 0.15)',
      '--cell-border': '#f472b6',
      '--x-color': '#db2777',
      '--o-color': '#7c3aed',
      '--accent-glow': 'rgba(219, 39, 119, 0.18)',
      '--overlay-bg': 'rgba(253, 242, 248, 0.90)',
    },
  },
  {
    id: 'local-lavender-sky',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Lavender Sky',
    description: '',
    price_gold: 160,
    theme_tokens: {
      '--board-bg': '#eef2ff',
      '--grid-line': '#818cf8',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(129, 140, 248, 0.15)',
      '--cell-border': '#818cf8',
      '--x-color': '#4f46e5',
      '--o-color': '#0891b2',
      '--accent-glow': 'rgba(79, 70, 229, 0.18)',
      '--overlay-bg': 'rgba(238, 242, 255, 0.90)',
    },
  },
  {
    id: 'local-sunburst-gold',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Sunburst Gold',
    description: '',
    price_gold: 200,
    theme_tokens: {
      '--board-bg': '#fefce8',
      '--grid-line': '#f59e0b',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(245, 158, 11, 0.15)',
      '--cell-border': '#f59e0b',
      '--x-color': '#ea580c',
      '--o-color': '#059669',
      '--accent-glow': 'rgba(245, 158, 11, 0.22)',
      '--overlay-bg': 'rgba(254, 252, 232, 0.90)',
    },
  },
  {
    id: 'local-forest-sage',
    game_slug: null,
    item_type: 'board_theme',
    name: 'Forest Sage',
    description: '',
    price_gold: 240,
    theme_tokens: {
      '--board-bg': '#ecfdf5',
      '--grid-line': '#34d399',
      '--cell-bg': 'transparent',
      '--cell-hover': 'rgba(52, 211, 153, 0.16)',
      '--cell-border': '#34d399',
      '--x-color': '#047857',
      '--o-color': '#f43f5e',
      '--accent-glow': 'rgba(16, 185, 129, 0.20)',
      '--overlay-bg': 'rgba(236, 253, 245, 0.90)',
    },
  },
];

export function usePlatformData(userId: string | null, accessToken: string | null, serverUrl: string) {
  const [remoteProfile, setRemoteProfile] = useState<Profile | null>(null);
  const [remoteRatings, setRemoteRatings] = useState<Record<string, GameRating>>({});
  const [storeItems, setStoreItems] = useState<StoreItem[]>(FALLBACK_STORE_ITEMS);
  const [remoteInventory, setRemoteInventory] = useState<InventoryItem[]>([]);
  const [localState, setLocalState] = useState<LocalArcadeState>(() => loadLocalArcadeState());
  const [loading, setLoading] = useState(false);

  const isRemoteMode = Boolean(userId && isSupabaseConfigured);

  const refreshStoreItems = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from('store_items')
      .select('id, game_slug, item_type, name, description, price_gold, theme_tokens')
      .order('price_gold', { ascending: true });

    if (!error && data && data.length > 0) {
      setStoreItems(data as StoreItem[]);
    }
  }, []);

  const refreshUserData = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) {
      setRemoteProfile(null);
      setRemoteRatings({});
      setRemoteInventory([]);
      return;
    }

    setLoading(true);
    try {
      const [profileRes, ratingsRes, invRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, avatar_url, gold_balance, xp, matches_played, matches_completed, created_at')
          .eq('id', userId)
          .maybeSingle(),
        supabase.from('game_ratings').select('*').eq('user_id', userId),
        supabase.from('user_inventory').select('*').eq('user_id', userId),
      ]);

      if (profileRes.data) {
        setRemoteProfile(profileRes.data as Profile);
      }

      if (ratingsRes.data) {
        const map: Record<string, GameRating> = {};
        for (const r of ratingsRes.data as GameRating[]) {
          map[r.game_slug] = r;
        }
        setRemoteRatings(map);
      }

      if (invRes.data) {
        setRemoteInventory(invRes.data as InventoryItem[]);
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refreshStoreItems();
  }, [refreshStoreItems]);

  useEffect(() => {
    void refreshUserData();
  }, [refreshUserData]);

  const profile: Profile = useMemo(() => {
    if (isRemoteMode && remoteProfile) return remoteProfile;
    return {
      id: 'local-player',
      username: 'Local Challenger',
      avatar_url: null,
      gold_balance: localState.goldBalance,
      xp: localState.xp,
      matches_played: localState.matchesPlayed,
      matches_completed: localState.matchesCompleted,
      created_at: new Date().toISOString(),
    };
  }, [isRemoteMode, remoteProfile, localState]);

  const ratings: Record<string, GameRating> = useMemo(() => {
    if (isRemoteMode) return remoteRatings;
    const mapped: Record<string, GameRating> = {};
    for (const [slug, r] of Object.entries(localState.ratings)) {
      mapped[slug] = {
        user_id: 'local-player',
        game_slug: slug,
        elo_rating: r.elo,
        wins: r.wins,
        losses: r.losses,
        draws: r.draws,
      };
    }
    return mapped;
  }, [isRemoteMode, remoteRatings, localState.ratings]);

  const inventory: InventoryItem[] = useMemo(() => {
    if (isRemoteMode) return remoteInventory;
    return localState.unlockedIds.map((itemId) => ({
      user_id: 'local-player',
      item_id: itemId,
      is_equipped: localState.equippedId === itemId,
      unlocked_at: new Date().toISOString(),
    }));
  }, [isRemoteMode, remoteInventory, localState.unlockedIds, localState.equippedId]);

  const equippedItem = useMemo(() => {
    const equippedInv = inventory.find((i) => i.is_equipped);
    if (equippedInv) {
      const match = storeItems.find((s) => s.id === equippedInv.item_id);
      if (match) return match;
    }
    return storeItems[0] || FALLBACK_STORE_ITEMS[0];
  }, [inventory, storeItems]);

  const equippedTheme: ThemeTokens = useMemo(() => {
    return {
      ...DEFAULT_THEME_TOKENS,
      ...(equippedItem?.theme_tokens || {}),
    };
  }, [equippedItem]);

  const buyItem = useCallback(
    async (itemId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isRemoteMode) {
        const item = storeItems.find((s) => s.id === itemId);
        if (!item) return { ok: false, error: 'Theme not found.' };
        if (localState.unlockedIds.includes(itemId)) {
          return { ok: false, error: 'You already own this theme.' };
        }
        if (localState.goldBalance < item.price_gold) {
          return { ok: false, error: 'Not enough Gold. Win bot matches to earn more!' };
        }
        const next: LocalArcadeState = {
          ...localState,
          goldBalance: localState.goldBalance - item.price_gold,
          unlockedIds: [...localState.unlockedIds, itemId],
        };
        saveLocalArcadeState(next);
        setLocalState(next);
        return { ok: true };
      }

      if (!accessToken || !serverUrl) {
        return { ok: false, error: 'Connect to the online arena server to purchase themes.' };
      }
      try {
        const res = await fetch(`${serverUrl.replace(/\/$/, '')}/api/shop/buy`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ itemId }),
        });
        const body = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !body.ok) {
          return { ok: false, error: body.error || 'Purchase failed' };
        }
        await refreshUserData();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error contacting shop server.' };
      }
    },
    [isRemoteMode, storeItems, localState, accessToken, serverUrl, refreshUserData]
  );

  const equipItem = useCallback(
    async (itemId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!isRemoteMode) {
        if (!localState.unlockedIds.includes(itemId)) {
          return { ok: false, error: 'Unlock this theme first.' };
        }
        const next: LocalArcadeState = {
          ...localState,
          equippedId: itemId,
        };
        saveLocalArcadeState(next);
        setLocalState(next);
        return { ok: true };
      }

      const { error } = await supabase.rpc('equip_store_item', { p_item_id: itemId });
      if (error) {
        return { ok: false, error: error.message };
      }
      await refreshUserData();
      return { ok: true };
    },
    [isRemoteMode, localState, refreshUserData]
  );

  const updateLocalBalances = useCallback(
    (newGold: number, newXp: number, gameSlug: string, newElo: number) => {
      setRemoteProfile((prev) =>
        prev ? { ...prev, gold_balance: newGold, xp: newXp } : prev
      );
      setRemoteRatings((prev) => {
        const existing = prev[gameSlug];
        if (!existing) return prev;
        return {
          ...prev,
          [gameSlug]: { ...existing, elo_rating: newElo },
        };
      });
    },
    []
  );

  const recordOfflineBotReward = useCallback(
    (
      gameSlug: string,
      result: 'win' | 'loss' | 'draw',
      goldEarned: number,
      xpEarned: number,
      completed: boolean
    ) => {
      if (isRemoteMode) return;
      setLocalState((prev) => {
        const prevRating = prev.ratings[gameSlug] || { elo: 1000, wins: 0, losses: 0, draws: 0 };
        const next: LocalArcadeState = {
          ...prev,
          goldBalance: prev.goldBalance + goldEarned,
          xp: prev.xp + xpEarned,
          matchesPlayed: prev.matchesPlayed + 1,
          matchesCompleted: prev.matchesCompleted + (completed ? 1 : 0),
          ratings: {
            ...prev.ratings,
            [gameSlug]: {
              ...prevRating,
              wins: prevRating.wins + (result === 'win' ? 1 : 0),
              losses: prevRating.losses + (result === 'loss' ? 1 : 0),
              draws: prevRating.draws + (result === 'draw' ? 1 : 0),
            },
          },
        };
        saveLocalArcadeState(next);
        return next;
      });
    },
    [isRemoteMode]
  );

  return {
    profile,
    ratings,
    storeItems,
    inventory,
    equippedItem,
    equippedTheme,
    loading,
    isRemoteMode,
    refreshUserData,
    buyItem,
    equipItem,
    updateLocalBalances,
    recordOfflineBotReward,
  };
}
