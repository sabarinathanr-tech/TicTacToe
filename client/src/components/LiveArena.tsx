import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Coins,
  Flag,
  History,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { getGameEngine } from '../engine/registry';
import { ClassicTTTState } from '../engine/tictactoe';
import { UltimateTTTState } from '../engine/ultimateTtt';
import { DEFAULT_THEME_TOKENS, MatchEndedPayload, MatchSnapshot } from '../types/platform';
import { ClassicBoard } from './ClassicBoard';
import { UltimateBoard } from './UltimateBoard';

interface LiveArenaProps {
  match: MatchSnapshot;
  endedPayload: MatchEndedPayload | null;
  myUserId: string | null;
  opponentGraceSeconds: number | null;
  onMakeMove: (move: unknown) => void;
  onForfeit: () => void;
  onLeaveToHub: () => void;
  onPlayAgain: () => void;
}

export const LiveArena: React.FC<LiveArenaProps> = ({
  match,
  endedPayload,
  myUserId,
  opponentGraceSeconds,
  onMakeMove,
  onForfeit,
  onLeaveToHub,
  onPlayAgain,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(20);
  const engine = getGameEngine(match.gameSlug);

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
  const isDarkBoard =
    hasSolidBoardBg && ['#090418', '#04140d', '#140709', '#14110b'].includes(boardBg.toLowerCase());

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Top Action Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={endedPayload ? onLeaveToHub : onForfeit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition-all duration-150 hover:bg-stone-50 active:scale-[0.98]"
          >
            {endedPayload ? (
              <ArrowLeft className="h-3.5 w-3.5" />
            ) : (
              <Flag className="h-3.5 w-3.5 text-orange-500" />
            )}
            <span>{endedPayload ? 'Back to Hub' : 'Forfeit Match'}</span>
          </button>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-600">
              {match.isLocalOffline ? 'Local Bot Arena' : `${match.mode} Match`}
            </span>
            <h1 className="text-base font-extrabold text-slate-900 sm:text-lg">
              {engine?.displayName || match.gameSlug}
            </h1>
          </div>
        </div>

        {/* Shot Clock Pill */}
        {!endedPayload && (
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

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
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
                            color: '#ffffff',
                            backgroundColor: isX ? xColor : oColor,
                          }}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-black"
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
                    className="confetti-piece absolute top-0 rounded-xs"
                  />
                ))}
              </div>
            )}
            {match.gameSlug === 'tictactoe' && (
              <ClassicBoard
                state={currentState as ClassicTTTState}
                canInteract={isMyTurn}
                onSelectCell={(cell) => onMakeMove({ cell })}
                boardTheme={boardTheme}
                xColor={xColor}
                oColor={oColor}
                winningLine={endedPayload?.outcome.winningLine}
              />
            )}

            {match.gameSlug === 'ultimate-ttt' && (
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

        {/* Right Sidebar: Post-Match Breakdown & Move History */}
        <div className="space-y-4">
          {endedPayload && (
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              {/* Subtle Coloured Result Header (WINNER! / DRAW!) */}
              <div
                style={hasSolidBoardBg ? { backgroundColor: boardBg } : undefined}
                className={`flex flex-col items-center justify-center border-b border-stone-100 px-5 py-6 text-center transition-colors ${
                  hasSolidBoardBg
                    ? ''
                    : isWinnerX
                      ? 'bg-gradient-to-br from-teal-50 to-emerald-50/60'
                      : isWinnerO
                        ? 'bg-gradient-to-br from-orange-50 to-amber-50/60'
                        : 'bg-gradient-to-br from-teal-50/60 via-stone-50 to-orange-50/60'
                }`}
              >
                {endedPayload.outcome.status === 'draw' ? (
                  <>
                    <div className="flex items-center justify-center gap-3">
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-12 w-12">
                        <path
                          d="M25 25L75 75M75 25L25 75"
                          stroke={xColor}
                          strokeWidth="13"
                          strokeLinecap="round"
                        />
                      </svg>
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-12 w-12">
                        <circle
                          cx="50"
                          cy="50"
                          r="26"
                          fill="none"
                          stroke={oColor}
                          strokeWidth="12"
                        />
                      </svg>
                    </div>
                    <div
                      className={`mt-2 text-2xl font-black tracking-wide ${
                        isDarkBoard ? 'text-white' : 'text-slate-800'
                      }`}
                    >
                      {endedPayload.endReason === 'abandoned' ? 'ABANDONED!' : 'DRAW!'}
                    </div>
                  </>
                ) : (
                  <>
                    {endedPayload.outcome.winner === 0 ? (
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-14 w-14">
                        <path
                          d="M25 25L75 75M75 25L25 75"
                          stroke={xColor}
                          strokeWidth="13"
                          strokeLinecap="round"
                        />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-14 w-14">
                        <circle
                          cx="50"
                          cy="50"
                          r="26"
                          fill="none"
                          stroke={oColor}
                          strokeWidth="12"
                        />
                      </svg>
                    )}
                    <div
                      className={`mt-2 text-2xl font-black tracking-wide ${
                        isDarkBoard ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      WINNER!
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-bold ${
                        isDarkBoard ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      {endedPayload.outcome.winner === match.myPlayerIndex
                        ? 'You won this match'
                        : `${match.players[endedPayload.outcome.winner ?? 1]?.username} wins`}
                    </div>
                  </>
                )}
              </div>

              <div className="p-5">
                <p className="mb-3 text-center text-xs font-semibold capitalize text-slate-500">
                  Match status: {endedPayload.endReason.replace('_', ' ')}
                </p>

                {myReward ? (
                  <div className="space-y-2 rounded-xl border border-stone-200 bg-[#faf8f5] p-3.5 text-xs">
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
                      <span>Speed & Efficiency Bonus</span>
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

                    <div className="my-2 flex items-center justify-between border-t border-stone-200 pt-2 text-sm font-extrabold">
                      <span className="flex items-center gap-1.5 text-orange-700">
                        <Coins className="h-4 w-4 text-orange-500" />
                        Gold Earned
                      </span>
                      <span className="font-mono text-orange-700">
                        +{myReward.breakdown.totalGold}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="flex items-center gap-1 text-teal-700">
                        <Zap className="h-3.5 w-3.5" />
                        XP Earned
                      </span>
                      <span className="font-mono text-teal-700">
                        +{myReward.breakdown.xpDelta} XP
                      </span>
                    </div>

                    {myReward.breakdown.dailyCustomCapApplied && (
                      <p className="text-[10px] font-medium text-orange-700">
                        Daily 300 Gold cap for Custom Rooms reached.
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-500">Elo Rating Change</span>
                      <span
                        className={`font-mono font-bold ${
                          myReward.breakdown.eloDelta > 0
                            ? 'text-teal-600'
                            : myReward.breakdown.eloDelta < 0
                              ? 'text-rose-600'
                              : 'text-slate-600'
                        }`}
                      >
                        {myReward.breakdown.eloDelta >= 0 ? '+' : ''}
                        {myReward.breakdown.eloDelta} (Now {myReward.newElo})
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-stone-200 bg-[#faf8f5] p-3 text-xs text-slate-600">
                    <Sparkles className="mb-1 h-4 w-4 text-teal-600" />
                    Match completed. Sign in online for Ranked Elo & global leaderboards!
                  </div>
                )}

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    className="group flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white shadow-sm transition-all duration-150 hover:bg-teal-700 active:scale-[0.98]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-45" />
                    <span>Play Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveToHub}
                    className="rounded-xl border border-stone-200 bg-stone-100 px-4 py-2.5 text-xs font-bold text-slate-700 transition-all duration-150 hover:bg-stone-200 active:scale-[0.98]"
                  >
                    Hub
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Move History */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              <History className="h-4 w-4 text-teal-600" />
              <span>Move History ({(endedPayload?.moveHistory ?? match.moveHistory).length})</span>
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {(endedPayload?.moveHistory ?? match.moveHistory).length === 0 ? (
                <p className="py-4 text-center text-slate-400">No moves placed yet.</p>
              ) : (
                (endedPayload?.moveHistory ?? match.moveHistory).map((rec) => {
                  const m = rec.move as { board?: number; cell: number };
                  const label =
                    typeof m.board === 'number'
                      ? `Board #${m.board + 1}, Cell #${m.cell + 1}`
                      : `Cell #${m.cell + 1}`;
                  return (
                    <div
                      key={rec.moveNumber}
                      className="flex items-center justify-between rounded-lg border border-stone-100 bg-[#faf8f5] px-2.5 py-1.5"
                    >
                      <span className="font-mono text-slate-400">#{rec.moveNumber}</span>
                      <span
                        className={`font-black ${
                          rec.playerIndex === 0 ? 'text-teal-600' : 'text-orange-500'
                        }`}
                      >
                        {rec.playerIndex === 0 ? 'X' : 'O'}
                      </span>
                      <span className="font-medium text-slate-700">{label}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {(rec.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
