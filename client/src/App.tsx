import { useCallback, useEffect, useRef, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { AuthModal } from './components/AuthModal';
import { GameHub } from './components/GameHub';
import { GuestLinkBanner } from './components/GuestLinkBanner';
import { LeaderboardPage } from './components/LeaderboardPage';
import { LiveArena } from './components/LiveArena';
import { MatchmakingModal, ModeTab } from './components/MatchmakingModal';
import { ActiveTab, Navbar } from './components/Navbar';
import { ThemeShopPage } from './components/ThemeShopPage';
import { getGameEngine } from './engine/registry';
import { BotDifficulty, MatchOutcome, PlayerIndex } from './engine/types';
import { useNetworkAndSocket } from './hooks/useNetworkAndSocket';
import { usePlatformData } from './hooks/usePlatformData';
import { registerNativeOAuthListener } from './lib/auth';
import { triggerOutcomeHaptic, triggerTileHaptic } from './lib/haptics';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  DEFAULT_THEME_TOKENS,
  MatchEndedPayload,
  MatchSnapshot,
  MoveRecord,
  PersistedPlayerReward,
} from './types/platform';

function computeLocalBotReward(
  difficulty: BotDifficulty,
  playerElo: number,
  outcome: MatchOutcome,
  history: MoveRecord[],
  minMovesForWin: number,
  currentGold: number,
  currentXp: number
): PersistedPlayerReward {
  const botElo = difficulty === 'easy' ? 800 : difficulty === 'medium' ? 1100 : 1450;
  const modeMultiplier = difficulty === 'easy' ? 0.3 : difficulty === 'medium' ? 0.6 : 1.0;
  const expected = 1 / (1 + Math.pow(10, (botElo - playerElo) / 400));
  const opponentFactor = Number(Math.max(1.1, Math.min(1.9, 1 + (1 - expected))).toFixed(4));

  const playerMoves = history.filter((m) => m.playerIndex === 0);
  const avgTurnTimeMs =
    playerMoves.length > 0
      ? playerMoves.reduce((sum, m) => sum + m.elapsedMs, 0) / playerMoves.length
      : 10000;
  const clampedTurn = Math.max(1500, Math.min(20000, avgTurnTimeMs));
  const turnSpeed = Math.max(0, Math.min(0.18, 0.18 * (1 - (clampedTurn - 2500) / 17500)));
  const efficiency =
    outcome.status === 'win' && outcome.winner === 0
      ? Math.max(0, Math.min(0.12, 0.12 * (minMovesForWin / Math.max(minMovesForWin, history.length))))
      : 0;
  const speedBonus = Number(Math.min(0.3, turnSpeed + efficiency).toFixed(4));

  let drawFactor = 1.0;
  let totalGold = 0;
  let baseXp = 12;

  if (outcome.status === 'win' && outcome.winner === 0) {
    totalGold = Math.floor(40 * modeMultiplier * opponentFactor * (1 + speedBonus));
    baseXp = 40;
  } else if (outcome.status === 'draw') {
    drawFactor = 0.15;
    totalGold = Math.floor(40 * modeMultiplier * opponentFactor * drawFactor);
    baseXp = 20;
  }

  const xpDelta = Math.floor(baseXp * Math.max(0.5, modeMultiplier));

  return {
    breakdown: {
      baseGold: 40,
      modeMultiplier,
      opponentFactor,
      speedBonus,
      completionRate: 1,
      drawFactor,
      rawGold: totalGold,
      totalGold,
      xpDelta,
      dailyCustomCapApplied: false,
      eloDelta: 0,
    },
    newGoldBalance: currentGold + totalGold,
    newXp: currentXp + xpDelta,
    newElo: playerElo,
  };
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('hub');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [lobbyTarget, setLobbyTarget] = useState<{ slug: string; tab: ModeTab } | null>(null);
  const [systemNotice, setSystemNotice] = useState<string | null>(null);

  const [activeMatch, setActiveMatch] = useState<MatchSnapshot | null>(null);
  const [endedPayload, setEndedPayload] = useState<MatchEndedPayload | null>(null);
  const [opponentGraceSeconds, setOpponentGraceSeconds] = useState<number | null>(null);

  const localTurnTimerRef = useRef<number | null>(null);
  const localBotTimerRef = useRef<number | null>(null);
  const localTurnStartRef = useRef<number>(Date.now());

  // 1. Auth Session + Native Deep Link Listener
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        setAuthModalOpen(false);
      }
    });

    const unregisterNative = registerNativeOAuthListener(
      () => {
        void supabase.auth.getSession().then(({ data }) => setSession(data.session));
      },
      (errMsg) => setSystemNotice(errMsg)
    );

    return () => {
      sub.subscription.unsubscribe();
      unregisterNative();
    };
  }, []);

  const user = session?.user ?? null;
  const userId = user?.id ?? null;
  const accessToken = session?.access_token ?? null;
  const isGuest = Boolean(user?.is_anonymous);

  // 2. Network & Socket.IO Connection (keyed by userId so token refreshes never drop active matches)
  const { socket, connectionState, serverUrl } = useNetworkAndSocket(userId, accessToken);

  // 3. Profile, Ratings, Inventory & Shop Data
  const {
    profile,
    ratings,
    storeItems,
    inventory,
    equippedTheme,
    isRemoteMode,
    refreshUserData,
    buyItem,
    equipItem,
    updateLocalBalances,
    recordOfflineBotReward,
  } = usePlatformData(userId, accessToken, serverUrl);

  // 4. Server Socket Match Listeners
  useEffect(() => {
    if (!socket) return;

    const onMatchFound = (snapshot: MatchSnapshot) => {
      setSystemNotice(null);
      setLobbyTarget(null);
      setEndedPayload(null);
      setOpponentGraceSeconds(null);
      setActiveMatch(snapshot);
    };

    const onMatchRestored = (snapshot: MatchSnapshot) => {
      setSystemNotice(null);
      setLobbyTarget(null);
      setEndedPayload(null);
      setOpponentGraceSeconds(null);
      setActiveMatch(snapshot);
    };

    const onNoActiveMatch = () => {
      setActiveMatch((prev) => {
        if (prev && !prev.isLocalOffline) {
          setSystemNotice('Arena server restarted; previous online match was closed without penalty.');
          return null;
        }
        return prev;
      });
    };

    const onSessionReplaced = () => {
      setActiveMatch((prev) => (prev && !prev.isLocalOffline ? null : prev));
      setSystemNotice('You connected from another tab or device. This session was paused.');
    };

    const onMatchUpdated = (payload: {
      matchId: string;
      state: unknown;
      turnDeadline: number;
      serverTime?: number;
      moveHistory: MoveRecord[];
    }) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          state: payload.state,
          turnDeadline: payload.turnDeadline,
          serverTime: payload.serverTime,
          moveHistory: payload.moveHistory,
          isPaused: false,
        };
      });
    };

    const onOpponentDisconnected = (payload: { matchId: string; graceSeconds: number }) => {
      setActiveMatch((prev) =>
        prev && prev.matchId === payload.matchId ? { ...prev, isPaused: true } : prev
      );
      setOpponentGraceSeconds(payload.graceSeconds);
    };

    const onOpponentReconnected = (payload: {
      matchId: string;
      turnDeadline: number;
      serverTime?: number;
      isPaused: boolean;
    }) => {
      setOpponentGraceSeconds(null);
      setActiveMatch((prev) =>
        prev && prev.matchId === payload.matchId
          ? {
              ...prev,
              turnDeadline: payload.turnDeadline,
              serverTime: payload.serverTime,
              isPaused: payload.isPaused,
            }
          : prev
      );
    };

    const onMatchEnded = (payload: MatchEndedPayload) => {
      setOpponentGraceSeconds(null);
      setEndedPayload(payload);

      setActiveMatch((current) => {
        if (!current) return current;
        if (payload.outcome.status === 'draw') {
          void triggerOutcomeHaptic('draw');
        } else if (payload.outcome.winner === current.myPlayerIndex) {
          void triggerOutcomeHaptic('win');
        } else {
          void triggerOutcomeHaptic('loss');
        }

        if (userId && payload.rewards[userId]) {
          const r = payload.rewards[userId];
          updateLocalBalances(r.newGoldBalance, r.newXp, current.gameSlug, r.newElo);
        }
        return current;
      });

      void refreshUserData();
    };

    socket.on('match_found', onMatchFound);
    socket.on('match_restored', onMatchRestored);
    socket.on('no_active_match', onNoActiveMatch);
    socket.on('session_replaced', onSessionReplaced);
    socket.on('match_updated', onMatchUpdated);
    socket.on('opponent_disconnected', onOpponentDisconnected);
    socket.on('opponent_reconnected', onOpponentReconnected);
    socket.on('match_ended', onMatchEnded);

    return () => {
      socket.off('match_found', onMatchFound);
      socket.off('match_restored', onMatchRestored);
      socket.off('no_active_match', onNoActiveMatch);
      socket.off('session_replaced', onSessionReplaced);
      socket.off('match_updated', onMatchUpdated);
      socket.off('opponent_disconnected', onOpponentDisconnected);
      socket.off('opponent_reconnected', onOpponentReconnected);
      socket.off('match_ended', onMatchEnded);
    };
  }, [socket, userId, refreshUserData, updateLocalBalances]);

  // Countdown tick for opponent reconnect grace banner
  useEffect(() => {
    if (opponentGraceSeconds === null || opponentGraceSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setOpponentGraceSeconds((prev) => (prev !== null && prev > 1 ? prev - 1 : prev));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [opponentGraceSeconds]);

  const clearLocalTimers = useCallback(() => {
    if (localTurnTimerRef.current !== null) {
      window.clearTimeout(localTurnTimerRef.current);
      localTurnTimerRef.current = null;
    }
    if (localBotTimerRef.current !== null) {
      window.clearTimeout(localBotTimerRef.current);
      localBotTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearLocalTimers(), [clearLocalTimers]);

  // 5. Offline Local Bot Match Runner
  const startOfflineBotMatch = useCallback(
    (gameSlug: string, difficulty: BotDifficulty) => {
      const engine = getGameEngine(gameSlug);
      if (!engine) return;
      clearLocalTimers();

      const matchId = `offline-${Date.now()}`;
      const botElo = difficulty === 'easy' ? 800 : difficulty === 'medium' ? 1100 : 1450;
      const snapshot: MatchSnapshot = {
        matchId,
        gameSlug,
        mode: 'bot',
        botDifficulty: difficulty,
        state: engine.getInitialState(),
        players: [
          {
            userId: userId || 'local-player',
            username: profile.username,
            avatarUrl: profile.avatar_url,
            elo: ratings[gameSlug]?.elo_rating ?? 1000,
            isBot: false,
            connected: true,
            themeTokens: equippedTheme,
          },
          {
            userId: `offline-bot-${difficulty}`,
            username: `GridBot (${difficulty[0].toUpperCase()}${difficulty.slice(1)})`,
            avatarUrl: null,
            elo: botElo,
            isBot: true,
            connected: true,
            themeTokens: DEFAULT_THEME_TOKENS,
          },
        ],
        myPlayerIndex: 0,
        turnDeadline: Date.now() + 20_000,
        serverTime: Date.now(),
        isPaused: false,
        moveHistory: [],
        isLocalOffline: true,
      };

      localTurnStartRef.current = Date.now();
      setSystemNotice(null);
      setLobbyTarget(null);
      setEndedPayload(null);
      setOpponentGraceSeconds(null);
      setActiveMatch(snapshot);
    },
    [clearLocalTimers, userId, profile, ratings, equippedTheme]
  );

  const finalizeOfflineMatch = useCallback(
    (
      match: MatchSnapshot,
      nextState: unknown,
      outcome: MatchOutcome,
      endReason: 'completed' | 'forfeit' | 'turn_timeout',
      nextHistory: MoveRecord[],
      minMovesForWin: number
    ) => {
      clearLocalTimers();
      const playerKey = match.players[0].userId;
      let rewards: Record<string, PersistedPlayerReward> = {};

      if (!isRemoteMode) {
        if (endReason === 'completed') {
          const r = computeLocalBotReward(
            match.botDifficulty ?? 'medium',
            match.players[0].elo,
            outcome,
            nextHistory,
            minMovesForWin,
            profile.gold_balance,
            profile.xp
          );
          rewards = { [playerKey]: r };
          const resType =
            outcome.status === 'draw' ? 'draw' : outcome.winner === 0 ? 'win' : 'loss';
          recordOfflineBotReward(
            match.gameSlug,
            resType,
            r.breakdown.totalGold,
            r.breakdown.xpDelta,
            true
          );
        } else {
          recordOfflineBotReward(match.gameSlug, 'loss', 0, 0, false);
        }
      }

      if (outcome.status === 'draw') {
        void triggerOutcomeHaptic('draw');
      } else if (outcome.winner === 0) {
        void triggerOutcomeHaptic('win');
      } else {
        void triggerOutcomeHaptic('loss');
      }

      setEndedPayload({
        matchId: match.matchId,
        state: nextState,
        outcome,
        endReason,
        moveHistory: nextHistory,
        rewards,
      });
    },
    [clearLocalTimers, isRemoteMode, profile.gold_balance, profile.xp, recordOfflineBotReward]
  );

  // Schedule local bot move + 20s turn timeout for offline matches
  useEffect(() => {
    if (!activeMatch?.isLocalOffline || endedPayload) return;

    const engine = getGameEngine(activeMatch.gameSlug);
    if (!engine) return;

    const state = activeMatch.state as { currentTurn: PlayerIndex };
    const currentTurn = state.currentTurn;

    if (currentTurn === 0) {
      const remainingMs = Math.max(100, activeMatch.turnDeadline - Date.now());
      localTurnTimerRef.current = window.setTimeout(() => {
        finalizeOfflineMatch(
          activeMatch,
          activeMatch.state,
          { status: 'win', winner: 1 },
          'turn_timeout',
          activeMatch.moveHistory,
          engine.minMovesForWin
        );
      }, remainingMs);
    } else {
      localBotTimerRef.current = window.setTimeout(() => {
        const botMove = engine.getBotMove(activeMatch.state, activeMatch.botDifficulty ?? 'medium');
        const nextState = engine.applyMove(activeMatch.state, botMove, 1);
        const elapsedMs = Math.max(200, Date.now() - localTurnStartRef.current);
        const nextHistory: MoveRecord[] = [
          ...activeMatch.moveHistory,
          {
            moveNumber: activeMatch.moveHistory.length + 1,
            playerIndex: 1,
            move: botMove,
            elapsedMs,
          },
        ];
        const outcome = engine.checkOutcome(nextState);

        if (outcome.status !== 'ongoing') {
          finalizeOfflineMatch(
            activeMatch,
            nextState,
            outcome,
            'completed',
            nextHistory,
            engine.minMovesForWin
          );
        } else {
          localTurnStartRef.current = Date.now();
          setActiveMatch((prev) =>
            prev
              ? {
                  ...prev,
                  state: nextState,
                  moveHistory: nextHistory,
                  turnDeadline: Date.now() + 20_000,
                  serverTime: Date.now(),
                }
              : prev
          );
        }
      }, 360);
    }

    return () => {
      clearLocalTimers();
    };
  }, [activeMatch, endedPayload, clearLocalTimers, finalizeOfflineMatch]);

  const handleMakeMove = (move: unknown) => {
    if (!activeMatch || endedPayload) return;

    if (activeMatch.isLocalOffline) {
      const engine = getGameEngine(activeMatch.gameSlug);
      if (!engine) return;
      const check = engine.validateMove(activeMatch.state, move, 0);
      if (!check.valid) return;

      void triggerTileHaptic();
      const nextState = engine.applyMove(activeMatch.state, move, 0);
      const elapsedMs = Math.max(200, Date.now() - localTurnStartRef.current);
      const nextHistory: MoveRecord[] = [
        ...activeMatch.moveHistory,
        { moveNumber: activeMatch.moveHistory.length + 1, playerIndex: 0, move, elapsedMs },
      ];
      const outcome = engine.checkOutcome(nextState);

      if (outcome.status !== 'ongoing') {
        finalizeOfflineMatch(
          activeMatch,
          nextState,
          outcome,
          'completed',
          nextHistory,
          engine.minMovesForWin
        );
      } else {
        localTurnStartRef.current = Date.now();
        setActiveMatch((prev) =>
          prev
            ? {
                ...prev,
                state: nextState,
                moveHistory: nextHistory,
                turnDeadline: Date.now() + 20_000,
                serverTime: Date.now(),
              }
            : prev
        );
      }
      return;
    }

    if (!socket) return;
    void triggerTileHaptic();
    socket.emit('make_move', { matchId: activeMatch.matchId, move }, (res: { ok: boolean }) => {
      if (!res?.ok) {
        // Authoritative server rejected move; board remains synced
      }
    });
  };

  const handleForfeit = () => {
    if (!activeMatch) return;
    clearLocalTimers();
    if (activeMatch.isLocalOffline) {
      const engine = getGameEngine(activeMatch.gameSlug);
      finalizeOfflineMatch(
        activeMatch,
        activeMatch.state,
        { status: 'win', winner: 1 },
        'forfeit',
        activeMatch.moveHistory,
        engine?.minMovesForWin ?? 5
      );
      return;
    }
    socket?.emit('forfeit_match', { matchId: activeMatch.matchId });
  };

  const handleLeaveToHub = () => {
    clearLocalTimers();
    setActiveMatch(null);
    setEndedPayload(null);
    setOpponentGraceSeconds(null);
  };

  const handlePlayAgain = () => {
    const slug = activeMatch?.gameSlug;
    const wasOffline = activeMatch?.isLocalOffline;
    const botDiff = activeMatch?.botDifficulty;
    handleLeaveToHub();
    if (slug) {
      if (wasOffline) {
        startOfflineBotMatch(slug, botDiff ?? 'medium');
      } else {
        setLobbyTarget({ slug, tab: 'ranked' });
      }
    }
  };

  const handleQuickBotFinished = useCallback(
    (
      gameSlug: string,
      difficulty: BotDifficulty,
      outcome: MatchOutcome,
      moveCount: number,
      avgTurnTimeMs: number
    ) => {
      if (isRemoteMode) return null;
      const eng = getGameEngine(gameSlug);
      const reward = computeLocalBotReward(
        difficulty,
        ratings[gameSlug]?.elo_rating ?? 1000,
        outcome,
        Array.from({ length: Math.max(1, Math.ceil(moveCount / 2)) }, (_, i) => ({
          moveNumber: i + 1,
          playerIndex: 0 as PlayerIndex,
          move: {},
          elapsedMs: avgTurnTimeMs,
        })),
        eng?.minMovesForWin ?? 5,
        profile.gold_balance,
        profile.xp
      );
      const resType = outcome.status === 'draw' ? 'draw' : outcome.winner === 0 ? 'win' : 'loss';
      recordOfflineBotReward(
        gameSlug,
        resType,
        reward.breakdown.totalGold,
        reward.breakdown.xpDelta,
        true
      );
      return {
        goldEarned: reward.breakdown.totalGold,
        xpEarned: reward.breakdown.xpDelta,
      };
    },
    [isRemoteMode, ratings, profile.gold_balance, profile.xp, recordOfflineBotReward]
  );

  const handleEquipAndSync = async (itemId: string) => {
    const res = await equipItem(itemId);
    if (res.ok && socket?.connected) {
      socket.emit('refresh_profile');
    }
    return res;
  };

  const handleSignOut = async () => {
    handleLeaveToHub();
    await supabase.auth.signOut();
  };

  return (
    <div className="min-h-screen text-slate-900">
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'hub' && activeMatch && (endedPayload || activeMatch.isLocalOffline)) {
            handleLeaveToHub();
          }
          setActiveTab(tab);
        }}
        connectionState={connectionState}
        profile={profile}
        isGuest={isGuest}
        isAuthenticated={Boolean(user)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={() => void handleSignOut()}
        inMatch={Boolean(activeMatch)}
      />

      {isGuest && !activeMatch && <GuestLinkBanner />}

      {systemNotice && (
        <div className="mx-auto mt-3 max-w-6xl px-4">
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            <span>{systemNotice}</span>
            <button
              type="button"
              onClick={() => setSystemNotice(null)}
              className="ml-4 font-bold text-amber-900 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="pb-16">
        {activeMatch ? (
          <LiveArena
            match={activeMatch}
            endedPayload={endedPayload}
            myUserId={userId}
            opponentGraceSeconds={opponentGraceSeconds}
            onMakeMove={handleMakeMove}
            onForfeit={handleForfeit}
            onPlayAgain={handlePlayAgain}
          />
        ) : activeTab === 'hub' ? (
          <GameHub
            ratings={ratings}
            equippedTheme={equippedTheme}
            isRemoteMode={isRemoteMode}
            onOpenMatchmaking={(slug, tab) => setLobbyTarget({ slug, tab })}
            onQuickBotFinished={handleQuickBotFinished}
          />
        ) : activeTab === 'leaderboard' ? (
          <LeaderboardPage profile={profile} ratings={ratings} />
        ) : (
          <ThemeShopPage
            profile={profile}
            storeItems={storeItems}
            inventory={inventory}
            onBuyItem={buyItem}
            onEquipItem={handleEquipAndSync}
          />
        )}
      </main>

      <MatchmakingModal
        open={Boolean(lobbyTarget)}
        gameSlug={lobbyTarget?.slug || 'tictactoe'}
        initialTab={lobbyTarget?.tab}
        currentElo={ratings[lobbyTarget?.slug || 'tictactoe']?.elo_rating ?? 1000}
        connectionState={connectionState}
        isAuthenticated={Boolean(user)}
        socket={socket}
        onClose={() => setLobbyTarget(null)}
        onRequireAuth={() => setAuthModalOpen(true)}
        onStartOfflineBot={startOfflineBotMatch}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default App;
