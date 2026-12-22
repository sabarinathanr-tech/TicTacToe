import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Check, Coins, Lock, Share2, Swords, Trophy, Users, Zap } from 'lucide-react';
import { COMING_SOON_GAMES, getGameEngine } from '../engine/registry';
import { ClassicTTTState } from '../engine/tictactoe';
import { BotDifficulty, MatchOutcome, PlayerIndex } from '../engine/types';
import { UltimateTTTState } from '../engine/ultimateTtt';
import { triggerOutcomeHaptic, triggerTileHaptic } from '../lib/haptics';
import {
  GameRating,
  getReadableOnLight,
  isDarkColor,
  ThemeTokens,
} from '../types/platform';
import { ClassicBoard } from './ClassicBoard';
import { ModeTab } from './MatchmakingModal';
import { UltimateBoard } from './UltimateBoard';

interface GameHubProps {
  ratings: Record<string, GameRating>;
  equippedTheme: ThemeTokens;
  isRemoteMode: boolean;
  onOpenMatchmaking: (gameSlug: string, tab: ModeTab) => void;
  onQuickBotFinished: (
    gameSlug: string,
    difficulty: BotDifficulty,
    outcome: MatchOutcome,
    moveCount: number,
    avgTurnTimeMs: number
  ) => { goldEarned: number; xpEarned: number } | null;
}

const CONFETTI_PIECES = [
  { left: '4%', color: '#14b8a6', delay: '0s', dur: '1.5s', size: 8 },
  { left: '10%', color: '#f97316', delay: '0.07s', dur: '1.7s', size: 8 },
  { left: '16%', color: '#f59e0b', delay: '0.03s', dur: '1.45s', size: 10 },
  { left: '22%', color: '#0d9488', delay: '0.11s', dur: '1.65s', size: 7 },
  { left: '28%', color: '#fb7185', delay: '0.02s', dur: '1.55s', size: 9 },
  { left: '34%', color: '#38bdf8', delay: '0.13s', dur: '1.8s', size: 8 },
  { left: '40%', color: '#f59e0b', delay: '0.05s', dur: '1.4s', size: 9 },
  { left: '46%', color: '#14b8a6', delay: '0.09s', dur: '1.6s', size: 8 },
  { left: '52%', color: '#f97316', delay: '0.01s', dur: '1.7s', size: 10 },
  { left: '58%', color: '#a855f7', delay: '0.12s', dur: '1.5s', size: 7 },
  { left: '64%', color: '#0d9488', delay: '0.04s', dur: '1.75s', size: 9 },
  { left: '70%', color: '#fb7185', delay: '0.1s', dur: '1.55s', size: 8 },
  { left: '76%', color: '#f59e0b', delay: '0.02s', dur: '1.65s', size: 8 },
  { left: '82%', color: '#38bdf8', delay: '0.08s', dur: '1.5s', size: 9 },
  { left: '88%', color: '#14b8a6', delay: '0.05s', dur: '1.7s', size: 8 },
  { left: '94%', color: '#f97316', delay: '0.14s', dur: '1.6s', size: 9 },
];

export const GameHub: React.FC<GameHubProps> = ({
  ratings,
  equippedTheme,
  isRemoteMode,
  onOpenMatchmaking,
  onQuickBotFinished,
}) => {
  const [selectedSlug, setSelectedSlug] = useState<'tictactoe' | 'ultimate-ttt'>('tictactoe');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [boardState, setBoardState] = useState<ClassicTTTState | UltimateTTTState>(() =>
    getGameEngine('tictactoe')!.getInitialState() as ClassicTTTState
  );
  const [outcome, setOutcome] = useState<MatchOutcome>({ status: 'ongoing', winner: null });
  const [showEndBanner, setShowEndBanner] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [scoreByGame, setScoreByGame] = useState<
    Record<'tictactoe' | 'ultimate-ttt', { player: number; bot: number }>
  >({
    tictactoe: { player: 0, bot: 0 },
    'ultimate-ttt': { player: 0, bot: 0 },
  });
  const [lastReward, setLastReward] = useState<{ goldEarned: number; xpEarned: number } | null>(null);
  const [humanTimesMs, setHumanTimesMs] = useState<number[]>([]);
  const [sharedFeedback, setSharedFeedback] = useState(false);

  const turnStartedRef = useRef<number>(Date.now());
  const botTimerRef = useRef<number | null>(null);
  const endBannerTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);

  const engine = getGameEngine(selectedSlug)!;
  const xColor = equippedTheme['--x-color'] || '#0d9488';
  const oColor = equippedTheme['--o-color'] || '#f97316';
  const xCardColor = getReadableOnLight(xColor, '#0d9488');
  const oCardColor = getReadableOnLight(oColor, '#f97316');
  const boardBg = equippedTheme['--board-bg'] || 'transparent';
  const hasSolidBoardBg = boardBg !== 'transparent';
  const isDarkBoard = isDarkColor(boardBg);

  const resetBoard = useCallback(
    (slug: 'tictactoe' | 'ultimate-ttt' = selectedSlug) => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      if (endBannerTimerRef.current !== null) {
        window.clearTimeout(endBannerTimerRef.current);
        endBannerTimerRef.current = null;
      }
      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
        confettiTimerRef.current = null;
      }
      const eng = getGameEngine(slug)!;
      setBoardState(eng.getInitialState() as ClassicTTTState | UltimateTTTState);
      setOutcome({ status: 'ongoing', winner: null });
      setShowEndBanner(false);
      setShowConfetti(false);
      setLastReward(null);
      setHumanTimesMs([]);
      turnStartedRef.current = Date.now();
    },
    [selectedSlug]
  );

  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
      if (endBannerTimerRef.current !== null) window.clearTimeout(endBannerTimerRef.current);
      if (confettiTimerRef.current !== null) window.clearTimeout(confettiTimerRef.current);
    };
  }, []);

  const finishGame = useCallback(
    (nextOutcome: MatchOutcome, moveCount: number, times: number[]) => {
      setOutcome(nextOutcome);

      if (nextOutcome.status === 'win') {
        setScoreByGame((prev) => ({
          ...prev,
          [selectedSlug]: {
            player: prev[selectedSlug].player + (nextOutcome.winner === 0 ? 1 : 0),
            bot: prev[selectedSlug].bot + (nextOutcome.winner === 1 ? 1 : 0),
          },
        }));
      }

      if (nextOutcome.status === 'draw') {
        void triggerOutcomeHaptic('draw');
      } else if (nextOutcome.winner === 0) {
        void triggerOutcomeHaptic('win');
        setShowConfetti(true);
        confettiTimerRef.current = window.setTimeout(() => setShowConfetti(false), 2100);
      } else {
        void triggerOutcomeHaptic('loss');
      }

      if (!isRemoteMode) {
        const avgMs =
          times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 8000;
        const reward = onQuickBotFinished(selectedSlug, difficulty, nextOutcome, moveCount, avgMs);
        setLastReward(reward);
      }

      const delayMs = nextOutcome.status === 'draw' ? 350 : 700;
      endBannerTimerRef.current = window.setTimeout(() => {
        setShowEndBanner(true);
      }, delayMs);
    },
    [isRemoteMode, onQuickBotFinished, selectedSlug, difficulty]
  );

  const handleSelectMove = (move: unknown) => {
    if (outcome.status !== 'ongoing' || boardState.currentTurn !== 0) return;
    const check = engine.validateMove(boardState, move, 0);
    if (!check.valid) return;

    void triggerTileHaptic();
    const elapsed = Math.max(200, Date.now() - turnStartedRef.current);
    const nextTimes = [...humanTimesMs, elapsed];
    setHumanTimesMs(nextTimes);

    const afterHuman = engine.applyMove(boardState, move, 0) as ClassicTTTState | UltimateTTTState;
    setBoardState(afterHuman);

    const humanOutcome = engine.checkOutcome(afterHuman);
    if (humanOutcome.status !== 'ongoing') {
      finishGame(humanOutcome, afterHuman.moveCount, nextTimes);
      return;
    }

    botTimerRef.current = window.setTimeout(() => {
      const botMove = engine.getBotMove(afterHuman, difficulty);
      const afterBot = engine.applyMove(afterHuman, botMove, 1) as ClassicTTTState | UltimateTTTState;
      setBoardState(afterBot);
      turnStartedRef.current = Date.now();

      const botOutcome = engine.checkOutcome(afterBot);
      if (botOutcome.status !== 'ongoing') {
        finishGame(botOutcome, afterBot.moveCount, nextTimes);
      }
    }, 320);
  };

  const handleSwitchGame = (slug: 'tictactoe' | 'ultimate-ttt') => {
    if (slug === selectedSlug) return;
    setSelectedSlug(slug);
    resetBoard(slug);
  };

  const handleShareResult = async () => {
    const gameName = selectedSlug === 'tictactoe' ? 'Classic 3×3' : 'Ultimate 9×9';
    const scores = scoreByGame[selectedSlug];
    const resultText =
      outcome.status === 'draw'
        ? `Draw in ${gameName} (Score: You ${scores.player} - ${scores.bot} Bot) on GridArena!`
        : outcome.winner === 0
          ? `I won in ${gameName} against ${difficulty} Bot (Score: ${scores.player}-${scores.bot}) on GridArena!`
          : `Playing ${gameName} (Score: You ${scores.player} - ${scores.bot} Bot) on GridArena!`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'GridArena',
          text: resultText,
          url: window.location.href,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${resultText} ${window.location.href}`);
      }
      setSharedFeedback(true);
      window.setTimeout(() => setSharedFeedback(false), 1800);
    } catch {
      // User cancelled share sheet
    }
  };

  const currentTurn: PlayerIndex = boardState.currentTurn;
  const activeRating = ratings[selectedSlug];
  const currentElo = activeRating?.elo_rating ?? 1000;
  const currentScores = scoreByGame[selectedSlug];
  const containerWidth = selectedSlug === 'tictactoe' ? 'max-w-[560px]' : 'max-w-[600px]';

  return (
    <div className="mx-auto max-w-4xl space-y-12 px-4 py-7">
      {/* Default Playable Arena on Front Page */}
      <section className={`mx-auto w-full ${containerWidth} space-y-5 transition-all duration-200`}>
        {/* Row 1: Game Selector & Online Matchmaking */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100/90 p-1">
            <button
              type="button"
              onClick={() => handleSwitchGame('tictactoe')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all duration-150 ${
                selectedSlug === 'tictactoe'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Classic 3×3
            </button>
            <button
              type="button"
              onClick={() => handleSwitchGame('ultimate-ttt')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all duration-150 ${
                selectedSlug === 'ultimate-ttt'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ultimate 9×9
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenMatchmaking(selectedSlug, 'ranked')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all duration-150 hover:bg-teal-700 active:scale-[0.98]"
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Play Online · {currentElo}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenMatchmaking(selectedSlug, 'custom')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-all duration-150 hover:border-teal-300 hover:text-teal-700 active:scale-[0.98]"
            >
              <Users className="h-3.5 w-3.5 text-teal-600" />
              <span>Friend</span>
            </button>
          </div>
        </div>

        {/* Row 2: Bold Eye-Catching Scoreboard (YOU vs BOT) */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 transition-all duration-200 ${
              outcome.status === 'ongoing' && currentTurn === 0
                ? 'border-teal-400 bg-teal-50/75 shadow-sm'
                : 'border-stone-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                style={{ color: xCardColor }}
                className="text-xl font-black leading-none"
              >
                X
              </span>
              <span className="text-sm font-extrabold uppercase tracking-wide text-slate-800">
                You
              </span>
            </div>
            <span
              key={`p-${currentScores.player}`}
              className="animate-score-bump font-mono text-2xl font-black text-teal-700 sm:text-3xl"
            >
              {currentScores.player}
            </span>
          </div>

          <span className="text-xs font-black uppercase tracking-widest text-stone-400">
            VS
          </span>

          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 transition-all duration-200 ${
              outcome.status === 'ongoing' && currentTurn === 1
                ? 'border-orange-400 bg-orange-50/75 shadow-sm'
                : 'border-stone-200 bg-white'
            }`}
          >
            <span
              key={`b-${currentScores.bot}`}
              className="animate-score-bump font-mono text-2xl font-black text-orange-600 sm:text-3xl"
            >
              {currentScores.bot}
            </span>
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-extrabold uppercase tracking-wide text-slate-800">
                Bot
              </span>
              <span
                style={{ color: oCardColor }}
                className="text-xl font-black leading-none"
              >
                O
              </span>
            </div>
          </div>
        </div>

        {/* Row 3: Turn Indicator & Compact Bot Difficulty */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-h-[24px]">
            {outcome.status === 'ongoing' && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider transition-colors duration-200 ${
                  currentTurn === 0 ? 'text-teal-700' : 'text-orange-600'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full animate-pulse ${
                    currentTurn === 0 ? 'bg-teal-500' : 'bg-orange-500'
                  }`}
                />
                {currentTurn === 0 ? 'Your Turn' : 'Bot Thinking...'}
                {selectedSlug === 'ultimate-ttt' &&
                  currentTurn === 0 &&
                  ((boardState as UltimateTTTState).activeBoard === null
                    ? ' · Any Board'
                    : ` · Board #${((boardState as UltimateTTTState).activeBoard ?? 0) + 1}`)}
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100/80 p-0.5">
            <Bot className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDifficulty(d);
                  resetBoard(selectedSlug);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize transition-all ${
                  difficulty === d
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {d === 'medium' ? 'Med' : d}
              </button>
            ))}
          </div>
        </div>

        {/* Centered Board OR Tap-Center Result Screen with Confetti Shower & Victory Pop-Up */}
        <div className="relative py-2">
          {showConfetti && (
            <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
              {CONFETTI_PIECES.map((c, idx) => (
                <span
                  key={idx}
                  style={
                    {
                      left: c.left,
                      width: `${c.size}px`,
                      height: `${c.size * 1.4}px`,
                      backgroundColor: c.color,
                      '--fall-delay': c.delay,
                      '--fall-dur': c.dur,
                    } as React.CSSProperties
                  }
                  className="confetti-piece absolute top-0 rounded-sm"
                />
              ))}
            </div>
          )}

          {showEndBanner && outcome.status !== 'ongoing' ? (
            <button
              type="button"
              onClick={() => resetBoard(selectedSlug)}
              style={hasSolidBoardBg ? { backgroundColor: boardBg } : undefined}
              className={`animate-result-in mx-auto flex aspect-square w-full ${
                selectedSlug === 'tictactoe' ? 'max-w-[340px] sm:max-w-[360px]' : 'max-w-[440px]'
              } cursor-pointer flex-col items-center justify-center rounded-2xl p-6 text-center transition-transform duration-150 active:scale-[0.98] ${
                hasSolidBoardBg ? 'border border-black/5 shadow-sm' : 'border border-stone-200/80 bg-white/85 shadow-sm'
              }`}
            >
              {outcome.status === 'draw' ? (
                <>
                  <div className="flex items-center justify-center gap-4">
                    <svg viewBox="0 0 100 100" className="animate-mark-pop h-20 w-20 sm:h-24 sm:w-24">
                      <path
                        d="M24 24L76 76M76 24L24 76"
                        stroke={xColor}
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                    </svg>
                    <svg viewBox="0 0 100 100" className="animate-mark-pop h-20 w-20 sm:h-24 sm:w-24">
                      <circle
                        cx="50"
                        cy="50"
                        r="26"
                        fill="none"
                        stroke={oColor}
                        strokeWidth="11.5"
                      />
                    </svg>
                  </div>
                  <div
                    className={`mt-4 text-3xl font-black tracking-wide sm:text-4xl ${
                      isDarkBoard ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    DRAW!
                  </div>
                </>
              ) : (
                <>
                  {outcome.winner === 0 ? (
                    <svg viewBox="0 0 100 100" className="animate-mark-pop h-24 w-24 sm:h-28 sm:w-28">
                      <path
                        d="M24 24L76 76M76 24L24 76"
                        stroke={xColor}
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 100 100" className="animate-mark-pop h-24 w-24 sm:h-28 sm:w-28">
                      <circle
                        cx="50"
                        cy="50"
                        r="26"
                        fill="none"
                        stroke={oColor}
                        strokeWidth="11.5"
                      />
                    </svg>
                  )}
                  <div
                    className={`mt-4 text-3xl font-black tracking-wide sm:text-4xl ${
                      isDarkBoard ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    WINNER!
                  </div>
                </>
              )}

              {/* Smooth Victory / Reward Pop-Up Pill */}
              {lastReward && (lastReward.goldEarned > 0 || lastReward.xpEarned > 0) && (
                <div className="animate-toast-pop mt-4 inline-flex items-center gap-3 rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold shadow-sm ring-1 ring-black/5">
                  {outcome.winner === 0 && <Trophy className="h-3.5 w-3.5 text-amber-500" />}
                  {lastReward.goldEarned > 0 && (
                    <span className="inline-flex items-center gap-1 text-orange-700">
                      <Coins className="h-3.5 w-3.5 text-orange-500" />+{lastReward.goldEarned} Gold
                    </span>
                  )}
                  <span className="inline-flex items-center gap-0.5 text-teal-700">
                    <Zap className="h-3.5 w-3.5" />+{lastReward.xpEarned} XP
                  </span>
                </div>
              )}
            </button>
          ) : selectedSlug === 'tictactoe' ? (
            <ClassicBoard
              state={boardState as ClassicTTTState}
              canInteract={outcome.status === 'ongoing' && currentTurn === 0}
              onSelectCell={(cell) => handleSelectMove({ cell })}
              boardTheme={equippedTheme}
              winningLine={outcome.winningLine}
            />
          ) : (
            <UltimateBoard
              state={boardState as UltimateTTTState}
              canInteract={outcome.status === 'ongoing' && currentTurn === 0}
              onSelectMove={(move) => handleSelectMove(move)}
              boardTheme={equippedTheme}
              winningLine={outcome.winningLine}
            />
          )}
        </div>

        {/* Bottom Share Icon */}
        <div className="flex items-center justify-center pt-1">
          <button
            type="button"
            onClick={() => void handleShareResult()}
            title="Share score"
            aria-label="Share score"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 shadow-sm transition-all duration-150 hover:border-teal-300 hover:text-teal-700 active:scale-[0.97]"
          >
            {sharedFeedback ? (
              <>
                <Check className="h-4 w-4 text-teal-600" />
                <span className="text-teal-700">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                <span>Share</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Upcoming Modules */}
      <section className="mx-auto max-w-2xl space-y-3 pt-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Coming Soon
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {COMING_SOON_GAMES.map((game) => (
            <div
              key={game.gameSlug}
              className="flex items-center justify-between rounded-xl border border-stone-200/80 bg-white/80 px-4 py-3"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-800">{game.displayName}</h3>
                <span className="text-[11px] font-medium text-slate-400">{game.badge}</span>
              </div>
              <Lock className="h-4 w-4 text-slate-400" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
