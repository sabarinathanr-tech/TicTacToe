-- GridArena Multiplayer Arcade Platform
-- Idempotent PostgreSQL Migration for Supabase (Schema, RLS, Triggers, RPCs, Seed Data)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  gold_balance INTEGER NOT NULL DEFAULT 100 CHECK (gold_balance >= 0),
  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  matches_played INTEGER NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  matches_completed INTEGER NOT NULL DEFAULT 0 CHECK (matches_completed >= 0),
  daily_custom_gold INTEGER NOT NULL DEFAULT 0 CHECK (daily_custom_gold >= 0),
  last_custom_reset DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure xp column exists on existing deployments
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0);

CREATE TABLE IF NOT EXISTS public.game_ratings (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_slug TEXT NOT NULL,
  elo_rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  PRIMARY KEY (user_id, game_slug)
);

CREATE TABLE IF NOT EXISTS public.store_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_slug TEXT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('board_theme', 'piece_skin')),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  price_gold INTEGER NOT NULL CHECK (price_gold >= 0),
  theme_tokens JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.user_inventory (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  is_equipped BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_id TEXT,
  game_slug TEXT,
  gold_delta INTEGER NOT NULL,
  xp_delta INTEGER NOT NULL DEFAULT 0,
  elo_delta INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.wallet_ledger ADD COLUMN IF NOT EXISTS xp_delta INTEGER NOT NULL DEFAULT 0;

-- Indexes & Idempotency Constraints
CREATE INDEX IF NOT EXISTS idx_game_ratings_slug_elo ON public.game_ratings (game_slug, elo_rating DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_created ON public.wallet_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_inventory_user_equipped ON public.user_inventory (user_id, is_equipped);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_ledger_user_match_unique
  ON public.wallet_ledger (user_id, match_id)
  WHERE match_id IS NOT NULL;

-- ============================================================================
-- 2. SEED STORE ITEMS (Unlockable Board Themes)
-- ============================================================================

INSERT INTO public.store_items (game_slug, item_type, name, description, price_gold, theme_tokens)
VALUES
  (
    NULL,
    'board_theme',
    'Classic Teal',
    'Clean warm-white arena with vibrant turquoise grid lines, teal X, and coral-orange O.',
    0,
    '{
      "--board-bg": "transparent",
      "--grid-line": "#14b8a6",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(20, 184, 166, 0.09)",
      "--cell-border": "#14b8a6",
      "--x-color": "#0d9488",
      "--o-color": "#f97316",
      "--accent-glow": "rgba(13, 148, 136, 0.14)",
      "--overlay-bg": "rgba(250, 248, 245, 0.90)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Ocean Mint',
    'Vibrant turquoise arena with deep teal grid, charcoal X, and warm cream O.',
    80,
    '{
      "--board-bg": "#14bdac",
      "--grid-line": "#0da192",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(13, 161, 146, 0.24)",
      "--cell-border": "#0da192",
      "--x-color": "#475569",
      "--o-color": "#fef3c7",
      "--accent-glow": "rgba(20, 189, 172, 0.28)",
      "--overlay-bg": "rgba(20, 189, 172, 0.88)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Sunset Coral',
    'Warm peach-blush arena with coral grid lines, rose X, and amber O.',
    120,
    '{
      "--board-bg": "#fff1eb",
      "--grid-line": "#fb7185",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(251, 113, 133, 0.14)",
      "--cell-border": "#fb7185",
      "--x-color": "#e11d48",
      "--o-color": "#d97706",
      "--accent-glow": "rgba(251, 113, 133, 0.22)",
      "--overlay-bg": "rgba(255, 241, 235, 0.90)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Sakura Blossom',
    'Soft cherry blossom arena with rose grid lines, magenta X, and violet O.',
    140,
    '{
      "--board-bg": "#fdf2f8",
      "--grid-line": "#f472b6",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(244, 114, 182, 0.15)",
      "--cell-border": "#f472b6",
      "--x-color": "#db2777",
      "--o-color": "#7c3aed",
      "--accent-glow": "rgba(219, 39, 119, 0.18)",
      "--overlay-bg": "rgba(253, 242, 248, 0.90)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Lavender Sky',
    'Airy periwinkle arena with indigo grid lines, royal blue X, and cyan O.',
    160,
    '{
      "--board-bg": "#eef2ff",
      "--grid-line": "#818cf8",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(129, 140, 248, 0.15)",
      "--cell-border": "#818cf8",
      "--x-color": "#4f46e5",
      "--o-color": "#0891b2",
      "--accent-glow": "rgba(79, 70, 229, 0.18)",
      "--overlay-bg": "rgba(238, 242, 255, 0.90)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Sunburst Gold',
    'Warm buttercream arena with golden amber grid, burnt orange X, and emerald O.',
    200,
    '{
      "--board-bg": "#fefce8",
      "--grid-line": "#f59e0b",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(245, 158, 11, 0.15)",
      "--cell-border": "#f59e0b",
      "--x-color": "#ea580c",
      "--o-color": "#059669",
      "--accent-glow": "rgba(245, 158, 11, 0.22)",
      "--overlay-bg": "rgba(254, 252, 232, 0.90)"
    }'::jsonb
  ),
  (
    NULL,
    'board_theme',
    'Forest Sage',
    'Fresh mint-sage arena with emerald grid lines, deep green X, and coral O.',
    240,
    '{
      "--board-bg": "#ecfdf5",
      "--grid-line": "#34d399",
      "--cell-bg": "transparent",
      "--cell-hover": "rgba(52, 211, 153, 0.16)",
      "--cell-border": "#34d399",
      "--x-color": "#047857",
      "--o-color": "#f43f5e",
      "--accent-glow": "rgba(16, 185, 129, 0.20)",
      "--overlay-bg": "rgba(236, 253, 245, 0.90)"
    }'::jsonb
  )
ON CONFLICT (name) DO UPDATE
SET
  description = EXCLUDED.description,
  price_gold = EXCLUDED.price_gold,
  theme_tokens = EXCLUDED.theme_tokens;

-- ============================================================================
-- 3. PUBLIC READ-ONLY VIEWS (Non-sensitive columns + Leaderboard)
-- ============================================================================

CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  id,
  username,
  avatar_url,
  xp,
  matches_played,
  matches_completed,
  created_at
FROM public.profiles;

CREATE OR REPLACE VIEW public.leaderboard_entries AS
SELECT
  gr.user_id,
  gr.game_slug,
  gr.elo_rating,
  gr.wins,
  gr.losses,
  gr.draws,
  p.username,
  p.avatar_url,
  p.xp,
  p.matches_played,
  p.matches_completed
FROM public.game_ratings gr
JOIN public.profiles p ON p.id = gr.user_id;

GRANT SELECT ON public.public_profiles TO anon, authenticated;
GRANT SELECT ON public.leaderboard_entries TO anon, authenticated;

-- ============================================================================
-- 4. SIGNUP TRIGGER (Auto-generate profile, default ratings, starter theme)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_avatar TEXT;
  v_starter_item UUID;
BEGIN
  v_username := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'user_name'), ''),
    'Challenger_' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 6))
  );

  v_avatar := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'avatar_url'), '');

  INSERT INTO public.profiles (id, username, avatar_url, gold_balance, xp)
  VALUES (NEW.id, v_username, v_avatar, 100, 0)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.game_ratings (user_id, game_slug, elo_rating)
  VALUES
    (NEW.id, 'tictactoe', 1000),
    (NEW.id, 'ultimate-ttt', 1000)
  ON CONFLICT (user_id, game_slug) DO NOTHING;

  SELECT id INTO v_starter_item
  FROM public.store_items
  WHERE name = 'Classic Teal'
  LIMIT 1;

  IF v_starter_item IS NOT NULL THEN
    INSERT INTO public.user_inventory (user_id, item_id, is_equipped)
    VALUES (NEW.id, v_starter_item, TRUE)
    ON CONFLICT (user_id, item_id) DO NOTHING;
  END IF;

  INSERT INTO public.wallet_ledger (user_id, match_id, game_slug, gold_delta, xp_delta, elo_delta, reason)
  VALUES (NEW.id, NULL, NULL, 100, 0, 0, 'signup_bonus');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 5. ATOMIC SHOP PURCHASE, MATCH SETTLEMENT & SAFE EQUIP RPCS
-- ============================================================================

-- Atomic purchase RPC restricted strictly to service_role (backend server)
CREATE OR REPLACE FUNCTION public.purchase_store_item(p_user_id UUID, p_item_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_price INTEGER;
  v_item_name TEXT;
  v_balance INTEGER;
  v_already_owned BOOLEAN;
BEGIN
  SELECT price_gold, name INTO v_price, v_item_name
  FROM public.store_items
  WHERE id = p_item_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Item not found');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_inventory
    WHERE user_id = p_user_id AND item_id = p_item_id
  ) INTO v_already_owned;

  IF v_already_owned THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Item already owned');
  END IF;

  SELECT gold_balance INTO v_balance
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Profile not found');
  END IF;

  IF v_balance < v_price THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Insufficient gold balance');
  END IF;

  UPDATE public.profiles
  SET gold_balance = gold_balance - v_price
  WHERE id = p_user_id;

  INSERT INTO public.user_inventory (user_id, item_id, is_equipped)
  VALUES (p_user_id, p_item_id, FALSE);

  INSERT INTO public.wallet_ledger (user_id, match_id, game_slug, gold_delta, xp_delta, elo_delta, reason)
  VALUES (p_user_id, NULL, NULL, -v_price, 0, 0, 'shop_purchase:' || v_item_name);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'newBalance', v_balance - v_price,
    'itemId', p_item_id,
    'itemName', v_item_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_store_item(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_store_item(UUID, UUID) TO service_role;

-- Atomic, idempotent match settlement RPC restricted strictly to service_role
CREATE OR REPLACE FUNCTION public.settle_match_reward(
  p_user_id UUID,
  p_match_id TEXT,
  p_game_slug TEXT,
  p_mode TEXT,
  p_result TEXT,
  p_raw_gold INTEGER,
  p_xp_delta INTEGER,
  p_elo_delta INTEGER,
  p_is_completed BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_profile RECORD;
  v_rating RECORD;
  v_existing RECORD;
  v_daily_used INTEGER;
  v_gold_delta INTEGER;
  v_cap_applied BOOLEAN := FALSE;
  v_new_gold INTEGER;
  v_new_xp INTEGER;
  v_new_elo INTEGER;
  v_is_ranked BOOLEAN := (p_mode = 'ranked');
  v_win_inc INTEGER := 0;
  v_loss_inc INTEGER := 0;
  v_draw_inc INTEGER := 0;
BEGIN
  SELECT gold_balance, xp, matches_played, matches_completed, daily_custom_gold, last_custom_reset
  INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Profile not found');
  END IF;

  -- Idempotency guard: if this match was already settled for this user, return current balances
  SELECT gold_delta, xp_delta, elo_delta
  INTO v_existing
  FROM public.wallet_ledger
  WHERE user_id = p_user_id AND match_id = p_match_id
  LIMIT 1;

  IF FOUND THEN
    SELECT elo_rating INTO v_rating
    FROM public.game_ratings
    WHERE user_id = p_user_id AND game_slug = p_game_slug;

    RETURN jsonb_build_object(
      'ok', TRUE,
      'idempotent', TRUE,
      'goldDelta', v_existing.gold_delta,
      'xpDelta', v_existing.xp_delta,
      'eloDelta', v_existing.elo_delta,
      'capApplied', FALSE,
      'newGoldBalance', v_profile.gold_balance,
      'newXp', v_profile.xp,
      'newElo', COALESCE(v_rating.elo_rating, 1000)
    );
  END IF;

  IF v_profile.last_custom_reset = v_today THEN
    v_daily_used := v_profile.daily_custom_gold;
  ELSE
    v_daily_used := 0;
  END IF;

  v_gold_delta := GREATEST(0, COALESCE(p_raw_gold, 0));
  IF p_mode = 'custom' AND v_gold_delta > 0 THEN
    IF v_gold_delta > GREATEST(0, 300 - v_daily_used) THEN
      v_gold_delta := GREATEST(0, 300 - v_daily_used);
      v_cap_applied := TRUE;
    END IF;
  END IF;

  v_new_gold := GREATEST(0, v_profile.gold_balance + v_gold_delta);
  v_new_xp := GREATEST(0, v_profile.xp + GREATEST(0, COALESCE(p_xp_delta, 0)));

  UPDATE public.profiles
  SET
    gold_balance = v_new_gold,
    xp = v_new_xp,
    matches_played = v_profile.matches_played + 1,
    matches_completed = v_profile.matches_completed + CASE WHEN p_is_completed THEN 1 ELSE 0 END,
    daily_custom_gold = CASE WHEN p_mode = 'custom' THEN v_daily_used + v_gold_delta ELSE v_daily_used END,
    last_custom_reset = v_today
  WHERE id = p_user_id;

  SELECT elo_rating, wins, losses, draws
  INTO v_rating
  FROM public.game_ratings
  WHERE user_id = p_user_id AND game_slug = p_game_slug
  FOR UPDATE;

  IF v_is_ranked THEN
    v_new_elo := GREATEST(100, COALESCE(v_rating.elo_rating, 1000) + COALESCE(p_elo_delta, 0));
    IF p_result IN ('win', 'forfeit_win') THEN
      v_win_inc := 1;
    ELSIF p_result IN ('loss', 'forfeit_loss') THEN
      v_loss_inc := 1;
    ELSIF p_result = 'draw' THEN
      v_draw_inc := 1;
    END IF;
  ELSE
    v_new_elo := COALESCE(v_rating.elo_rating, 1000);
  END IF;

  INSERT INTO public.game_ratings (user_id, game_slug, elo_rating, wins, losses, draws)
  VALUES (p_user_id, p_game_slug, v_new_elo, v_win_inc, v_loss_inc, v_draw_inc)
  ON CONFLICT (user_id, game_slug) DO UPDATE
  SET
    elo_rating = v_new_elo,
    wins = public.game_ratings.wins + v_win_inc,
    losses = public.game_ratings.losses + v_loss_inc,
    draws = public.game_ratings.draws + v_draw_inc;

  INSERT INTO public.wallet_ledger (user_id, match_id, game_slug, gold_delta, xp_delta, elo_delta, reason)
  VALUES (
    p_user_id,
    p_match_id,
    p_game_slug,
    v_gold_delta,
    GREATEST(0, COALESCE(p_xp_delta, 0)),
    CASE WHEN v_is_ranked THEN COALESCE(p_elo_delta, 0) ELSE 0 END,
    'match_' || p_mode || '_' || p_result
  );

  RETURN jsonb_build_object(
    'ok', TRUE,
    'idempotent', FALSE,
    'goldDelta', v_gold_delta,
    'xpDelta', GREATEST(0, COALESCE(p_xp_delta, 0)),
    'eloDelta', CASE WHEN v_is_ranked THEN COALESCE(p_elo_delta, 0) ELSE 0 END,
    'capApplied', v_cap_applied,
    'newGoldBalance', v_new_gold,
    'newXp', v_new_xp,
    'newElo', v_new_elo
  );
END;
$$;

REVOKE ALL ON FUNCTION public.settle_match_reward(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_match_reward(UUID, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, INTEGER, BOOLEAN) TO service_role;

-- Safe equip RPC for authenticated users (SECURITY DEFINER enforces ownership + single equipped item per item_type)
CREATE OR REPLACE FUNCTION public.equip_store_item(p_item_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item_type TEXT;
  v_owned BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT si.item_type INTO v_item_type
  FROM public.store_items si
  WHERE si.id = p_item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store item not found';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_inventory ui
    WHERE ui.user_id = v_uid AND ui.item_id = p_item_id
  ) INTO v_owned;

  IF NOT v_owned THEN
    RAISE EXCEPTION 'Item is not owned by user';
  END IF;

  UPDATE public.user_inventory ui
  SET is_equipped = FALSE
  FROM public.store_items si
  WHERE ui.item_id = si.id
    AND ui.user_id = v_uid
    AND si.item_type = v_item_type;

  UPDATE public.user_inventory
  SET is_equipped = TRUE
  WHERE user_id = v_uid AND item_id = p_item_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.equip_store_item(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_store_item(UUID) TO authenticated;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) & COLUMN PRIVILEGES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;

-- Revoke direct write permissions from client roles on protected economy tables
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.game_ratings FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.store_items FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_inventory FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.wallet_ledger FROM anon, authenticated;

-- Column-restricted public SELECT on profiles (non-sensitive columns for anon; own gold/xp for authenticated)
REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, xp, matches_played, matches_completed, created_at) ON public.profiles TO anon;
GRANT SELECT (id, username, avatar_url, gold_balance, xp, matches_played, matches_completed, created_at) ON public.profiles TO authenticated;

GRANT SELECT ON public.game_ratings TO anon, authenticated;
GRANT SELECT ON public.store_items TO anon, authenticated;
GRANT SELECT ON public.user_inventory TO authenticated;
GRANT SELECT ON public.wallet_ledger TO authenticated;

-- Policies: profiles
DROP POLICY IF EXISTS "Public select profiles" ON public.profiles;
CREATE POLICY "Public select profiles"
  ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Policies: game_ratings
DROP POLICY IF EXISTS "Public select game_ratings" ON public.game_ratings;
CREATE POLICY "Public select game_ratings"
  ON public.game_ratings
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Policies: store_items
DROP POLICY IF EXISTS "Public select store_items" ON public.store_items;
CREATE POLICY "Public select store_items"
  ON public.store_items
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Policies: user_inventory
DROP POLICY IF EXISTS "Users select own inventory" ON public.user_inventory;
CREATE POLICY "Users select own inventory"
  ON public.user_inventory
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Policies: wallet_ledger
DROP POLICY IF EXISTS "Users select own ledger" ON public.wallet_ledger;
CREATE POLICY "Users select own ledger"
  ON public.wallet_ledger
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
