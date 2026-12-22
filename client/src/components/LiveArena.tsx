import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Flag,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { getGameEngine } from '../engine/registry';
import { ClassicTTTState } from '../engine/tictactoe';
import { UltimateTTTState } from '../engine/ultimateTtt';
import {
  DEFAULT_THEME_TOKENS,
  getReadableOnLight,
  isDarkColor,
  MatchEndedPayload,
  MatchSnapshot,
} from '../types/platform';
import { ClassicBoard } from './ClassicBoard';
import { UltimateBoard } from './UltimateBoard';

interface LiveArenaProps {
  match: MatchSnapshot;
  endedPayload: MatchEndedPayload | null;
  myUserId: string | null;
  opponentGraceSeconds: number | null;
  onMakeMove: (move: unknown) => void;
  onForfeit: () => void;
  onPlayAgain: () => void;
}

export const LiveArena: React.FC<LiveArenaProps> = ({
  match,
  endedPayload,
  myUserId,
  opponentGraceSeconds,
  onMakeMove,
  onForfeit,
  onPlayAgain,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [showEndBanner, setShowEndBanner] = useState(false);
  const [showResultPopup, setShowResultPopup] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const engine = getGameEngine(match.gameSlug);

  useEffect(() => {
    if (!endedPayload) {
      setShowEndBanner(false);
      setShowResultPopup(false);
      setShowBreakdown(false);
      return;
    }
    setShowResultPopup(true);
    setShowBreakdown(false);
    const timer = window.setTimeout(() => setShowEndBanner(true), 550);
    return () => window.clearTimeout(timer);
  }, [endedPayload]);

  const clockOffsetMs = useMemo(() => {
    if (!match.serverTime) return 0;
    return match.serverTime - Date.now();
  }, [match.serverTime]);

  useEffect(() => {
    if (endedPayload || match.isPaused) return;
    const update = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const rem = Math.max(0, Math.ceil((match.turnDeadline - serverNow) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [match.turnDeadline, match.isPaused, endedPayload, clockOffsetMs]);

  const currentState = (endedPayload?.state ?? match.state) as ClassicTTTState | UltimateTTTState;
  const currentTurn = currentState.currentTurn;
  const isMyTurn = !endedPayload && !match.isPaused && currentTurn === match.myPlayerIndex;

  const player0 = match.players[0];
  const player1 = match.players[1];
  const boardTheme =
    match.players[match.myPlayerIndex]?.themeTokens || player0.themeTokens || DEFAULT_THEME_TOKENS;
  const xColor = player0.themeTokens?.['--x-color'] || boardTheme['--x-color'] || '#0d9488';
  const oColor = player1.themeTokens?.['--o-color'] || boardTheme['--o-color'] || '#f97316';
  const xCardColor = getReadableOnLight(xColor, '#0d9488');
  const oCardColor = getReadableOnLight(oColor, '#f97316');
  const boardBg = boardTheme['--board-bg'] || 'transparent';

  const myReward = useMemo(() => {
    if (!endedPayload) return null;
    const lookupKey = myUserId || player0.userId;
    return endedPayload.rewards[lookupKey] ?? null;
  }, [endedPayload, myUserId, player0.userId]);

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / 20) * 100));

  const isWinnerO = endedPayload?.outcome.status === 'win' && endedPayload.outcome.winner === 1;
  const isWinnerX = endedPayload?.outcome.status === 'win' && endedPayload.outcome.winner === 0;
  const didIWin =
    endedPayload?.outcome.status === 'win' && endedPayload.outcome.winner === match.myPlayerIndex;
  const hasSolidBoardBg = boardBg !== 'transparent';
  const isDarkBoard = isDarkColor(boardBg);

  return (
    <div className={`mx-auto max-w-2xl px-4 py-6 ${endedPayload && showResultPopup ? 'pb-36' : ''}`}>
      {/* Top Action Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!endedPayload && (
            <button
              type="button"
              onClick={onForfeit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition-all duration-150 hover:bg-stone-50 active:scale-[0.98]"
            >
              <Flag className="h-3.5 w-3.5 text-orange-500" />
              <span>Give Up</span>
            </button>
          )}

          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-600">
              {match.isLocalOffline ? 'Local Bot Arena' : `${match.mode} Match`}
            </span>
            <h1 className="text-base font-extrabold text-slate-900 sm:text-lg">
              {engine?.displayName || match.gameSlug}
            </h1>
          </div>
        </div>

        {/* Shot Clock Pill or Re-open Rewards Pill */}
        {!endedPayload ? (
          <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2 shadow-sm">
            <Clock
              className={`h-4 w-4 transition-colors ${
                secondsLeft <= 5 ? 'animate-pulse text-orange-600' : 'text-teal-600'
              }`}
            />
            <span className="text-xs font-bold text-slate-700">
              {match.isPaused ? 'Timer Paused' : `${secondsLeft}s turn clock`}
            </span>
          </div>
        ) : (
          !showResultPopup && (
            <button
              type="button"
              onClick={() => setShowResultPopup(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition-all duration-150 hover:bg-stone-50 active:scale-[0.98]"
            >
              <Award className="h-3.5 w-3.5 text-orange-500" />
              <span>Rewards</span>
            </button>
          )
        )}
      </div>

      {/* Opponent Reconnect Grace Banner */}
      {opponentGraceSeconds !== null && !endedPayload && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs font-medium text-orange-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600" />
          <span>
            Opponent disconnected. Holding match for up to <strong>{opponentGraceSeconds}s</strong> for mobile reconnect...
          </span>
        </div>
      )}

      <div className="space-y-5">
        {/* Main Board Column */}
        <div className="space-y-5">
          {/* Player Indicators + Shot Clock Bar */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-2 gap-3">
              {[player0, player1].map((p, idx) => {
                const isTurn = !endedPayload && currentTurn === idx;
                const isMe = match.myPlayerIndex === idx;
                const isX = idx === 0;
                const activeCardStyle = isTurn
                  ? isX
                    ? 'border-teal-400 bg-teal-50/75 shadow-sm'
                    : 'border-orange-400 bg-orange-50/75 shadow-sm'
                  : 'border-stone-200 bg-[#faf8f5]';

                return (
                  <div
                    key={p.userId + idx}
                    className={`flex items-center justify-between rounded-xl border p-3 transition-all duration-200 ${activeCardStyle}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          style={{
                            color: isX ? xCardColor : oCardColor,
                          }}
                          className="shrink-0 text-base font-black leading-none"
                        >
                          {isX ? 'X' : 'O'}
                        </span>
                        <span className="truncate text-sm font-bold text-slate-900">
                          {p.username}
                        </span>
                        {isMe && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              isX ? 'bg-teal-100 text-teal-800' : 'bg-orange-100 text-orange-800'
                            }`}
                          >
                            You
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">Elo {p.elo}</p>
                    </div>
                    {isTurn && (
                      <span
                        className={`h-2.5 w-2.5 shrink-0 animate-pulse rounded-full ${
                          isX ? 'bg-teal-500' : 'bg-orange-500'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {!endedPayload && (
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  style={{ width: `${progressPct}%` }}
                  className={`h-full transition-all duration-200 ${
                    secondsLeft <= 5
                      ? 'bg-rose-500'
                      : currentTurn === 1
                        ? 'bg-orange-500'
                        : 'bg-teal-500'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Current-Turn Indicator */}
          {!endedPayload && (
            <div className="text-center text-xs font-bold uppercase tracking-wider">
              {isMyTurn ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 ring-1 transition-colors duration-200 ${
                    match.myPlayerIndex === 0
                      ? 'bg-teal-50 text-teal-700 ring-teal-200'
                      : 'bg-orange-50 text-orange-700 ring-orange-200'
                  }`}
                >
                  Your Turn ({match.myPlayerIndex === 0 ? 'X' : 'O'})
                  {match.gameSlug === 'ultimate-ttt' &&
                    ((currentState as UltimateTTTState).activeBoard === null
                      ? ' — Free Choice: Play any open board'
                      : ` — Play in Sub-board #${((currentState as UltimateTTTState).activeBoard ?? 0) + 1}`)}
                </span>
              ) : (
                <span className="text-slate-500 transition-opacity duration-200">
                  Waiting for {match.players[currentTurn]?.username}...
                </span>
              )}
            </div>
          )}

          {/* Centered Game Board */}
          <div className="relative py-1">
            {didIWin && (
              <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
                {['10%', '22%', '34%', '46%', '58%', '70%', '82%', '90%'].map((left, idx) => (
                  <span
                    key={idx}
                    style={
                      {
                        left,
                        width: '8px',
                        height: '11px',
                        backgroundColor: ['#14b8a6', '#f97316', '#f59e0b', '#fb7185'][idx % 4],
                        '--fall-delay': `${idx * 0.05}s`,
                        '--fall-dur': '1.6s',
                      } as React.CSSProperties
                    }
                    className="confetti-piece absolute top-0 rounded-sm"
                  />
                ))}
              </div>
            )}
            {endedPayload && showEndBanner ? (
              <button
                type="button"
                onClick={onPlayAgain}
                style={hasSolidBoardBg ? { backgroundColor: boardBg } : undefined}
                aria-label="Tap center to restart"
                className={`animate-result-in mx-auto flex aspect-square w-full ${
                  match.gameSlug === 'tictactoe' ? 'max-w-[340px] sm:max-w-[360px]' : 'max-w-[440px]'
                } cursor-pointer flex-col items-center justify-center rounded-2xl p-6 text-center transition-transform duration-150 active:scale-[0.98] ${
                  hasSolidBoardBg ? 'border border-black/5 shadow-sm' : 'border border-stone-200/80 bg-white/85 shadow-sm'
                }`}
              >
                {endedPayload.outcome.status === 'draw' ? (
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
                      {endedPayload.endReason === 'abandoned' ? 'ABANDONED!' : 'DRAW!'}
                    </div>
                  </>
                ) : (
                  <>
                    {endedPayload.outcome.winner === 0 ? (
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
                    <div
                      className={`mt-1 text-xs font-bold ${
                        isDarkBoard ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {endedPayload.outcome.winner === match.myPlayerIndex
                        ? 'You won this match'
                        : `${match.players[endedPayload.outcome.winner ?? 1]?.username} wins`}
                    </div>
                  </>
                )}
              </button>
            ) : match.gameSlug === 'tictactoe' ? (
              <ClassicBoard
                state={currentState as ClassicTTTState}
                canInteract={isMyTurn}
                onSelectCell={(cell) => onMakeMove({ cell })}
                boardTheme={boardTheme}
                xColor={xColor}
                oColor={oColor}
                winningLine={endedPayload?.outcome.winningLine}
              />
            ) : (
              <UltimateBoard
                state={currentState as UltimateTTTState}
                canInteract={isMyTurn}
                onSelectMove={(move) => onMakeMove(move)}
                boardTheme={boardTheme}
                xColor={xColor}
                oColor={oColor}
                winningLine={endedPayload?.outcome.winningLine}
              />
            )}
          </div>
        </div>

      </div>

      {/* Floating Post-Match Rewards Toast / Popover (Non-blocking so center board remains tappable) */}
      {endedPayload && showResultPopup && (
        <div
          className="animate-toast-pop fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md overflow-hidden rounded-2xl border border-stone-200/90 bg-white/95 shadow-2xl backdrop-blur-md"
          role="region"
          aria-label="Match Rewards"
        >
          {/* Floating Card Header */}
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
                  endedPayload.outcome.status === 'draw'
                    ? 'bg-stone-100 text-slate-700'
                    : isWinnerX
                      ? 'bg-teal-50 text-teal-700'
                      : isWinnerO
                        ? 'bg-orange-50 text-orange-700'
                        : 'bg-stone-100 text-slate-700'
                }`}
              >
                {endedPayload.outcome.status === 'draw'
                  ? endedPayload.endReason === 'abandoned'
                    ? 'Abandoned'
                    : 'Draw'
                  : endedPayload.outcome.winner === match.myPlayerIndex
                    ? 'You Won'
                    : `${match.players[endedPayload.outcome.winner ?? 1]?.username} Wins`}
              </span>
              <span className="text-[11px] font-medium capitalize text-slate-400">
                {endedPayload.endReason.replace('_', ' ')}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {myReward && (
                <button
                  type="button"
                  onClick={() => setShowBreakdown((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-stone-100 hover:text-slate-900"
                >
                  <span>Details</span>
                  {showBreakdown ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowResultPopup(false)}
                aria-label="Dismiss rewards"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-3.5">
            {myReward ? (
              <>
                {showBreakdown && (
                  <div className="mb-3 space-y-1.5 rounded-xl border border-stone-200 bg-[#faf8f5] p-3 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Base Gold</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {myReward.breakdown.baseGold}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Mode Multiplier</span>
                      <span className="font-mono font-semibold text-slate-900">
                        ×{myReward.breakdown.modeMultiplier.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Opponent Elo Factor</span>
                      <span className="font-mono font-semibold text-slate-900">
                        ×{myReward.breakdown.opponentFactor.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Speed &amp; Efficiency Bonus</span>
                      <span className="font-mono font-bold text-teal-600">
                        +{(myReward.breakdown.speedBonus * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Completion Rate</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {(myReward.breakdown.completionRate * 100).toFixed(0)}%
                      </span>
                    </div>
                    {myReward.breakdown.drawFactor < 1 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Draw Payout Rate</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {(myReward.breakdown.drawFactor * 100).toFixed(0)}%
                        </span>
                      </div>
                    )}
                    {myReward.breakdown.dailyCustomCapApplied && (
                      <p className="pt-1 text-[11px] font-medium text-orange-700">
                        Daily 300 Gold cap for Custom Rooms reached.
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-orange-200/80 bg-orange-50/75 px-2 py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-700">
                      <Coins className="h-3 w-3 text-orange-500" />
                      <span>Gold</span>
                    </div>
                    <div className="mt-0.5 font-mono text-base font-black text-orange-700">
                      +{myReward.breakdown.totalGold}
                    </div>
                  </div>

                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/75 px-2 py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      <Zap className="h-3 w-3 text-teal-600" />
                      <span>XP</span>
                    </div>
                    <div className="mt-0.5 font-mono text-base font-black text-teal-700">
                      +{myReward.breakdown.xpDelta}
                    </div>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-[#faf8f5] px-2 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Elo ({myReward.newElo})
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-base font-black ${
                        myReward.breakdown.eloDelta > 0
                          ? 'text-teal-600'
                          : myReward.breakdown.eloDelta < 0
                            ? 'text-rose-600'
                            : 'text-slate-700'
                      }`}
                    >
                      {myReward.breakdown.eloDelta >= 0 ? '+' : ''}
                      {myReward.breakdown.eloDelta}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Sparkles className="h-4 w-4 shrink-0 text-teal-600" />
                <span>Match completed. Sign in online for Ranked Elo &amp; global leaderboards!</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
