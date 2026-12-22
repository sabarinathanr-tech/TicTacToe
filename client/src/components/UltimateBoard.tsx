import React from 'react';
import { PlayerIndex, WinningLine } from '../engine/types';
import { UltimateTTTMove, UltimateTTTState } from '../engine/ultimateTtt';
import { DEFAULT_THEME_TOKENS, isDarkColor, ThemeTokens } from '../types/platform';

interface UltimateBoardProps {
  state: UltimateTTTState;
  canInteract: boolean;
  onSelectMove: (move: UltimateTTTMove) => void;
  boardTheme?: ThemeTokens;
  xColor?: string;
  oColor?: string;
  winningLine?: WinningLine;
}

function getMacroStrikeCoords(macroLine: number[]): { x1: number; y1: number; x2: number; y2: number } | null {
  if (macroLine.length < 3) return null;
  const first = macroLine[0];
  const last = macroLine[macroLine.length - 1];
  const c1 = (first % 3) * 100 + 50;
  const r1 = Math.floor(first / 3) * 100 + 50;
  const c2 = (last % 3) * 100 + 50;
  const r2 = Math.floor(last / 3) * 100 + 50;
  const dx = c2 - c1;
  const dy = r2 - r1;
  const len = Math.hypot(dx, dy) || 1;
  const ext = 32;
  return {
    x1: c1 - (dx / len) * ext,
    y1: r1 - (dy / len) * ext,
    x2: c2 + (dx / len) * ext,
    y2: r2 + (dy / len) * ext,
  };
}

export const UltimateBoard: React.FC<UltimateBoardProps> = ({
  state,
  canInteract,
  onSelectMove,
  boardTheme = DEFAULT_THEME_TOKENS,
  xColor,
  oColor,
  winningLine,
}) => {
  const macroLine = winningLine?.macroLine;
  const macroWinSet = new Set(macroLine ?? []);
  const resolvedXColor = xColor || boardTheme['--x-color'] || '#0d9488';
  const resolvedOColor = oColor || boardTheme['--o-color'] || '#f97316';
  const gridLineColor = boardTheme['--grid-line'] || boardTheme['--cell-border'] || '#14b8a6';
  const boardBg = boardTheme['--board-bg'] || 'transparent';
  const cellHover = boardTheme['--cell-hover'] || 'rgba(20, 184, 166, 0.09)';
  const overlayBg = boardTheme['--overlay-bg'] || 'rgba(250, 248, 245, 0.90)';

  const macroWinnerIdx =
    macroLine && macroLine.length >= 3 ? state.macroBoard[macroLine[0]] : null;
  const strikeCoords = macroLine ? getMacroStrikeCoords(macroLine) : null;
  const strikeColor = macroWinnerIdx === 1 ? resolvedOColor : resolvedXColor;
  const hasBoardSurface = boardBg !== 'transparent';
  const darkSurface = isDarkColor(boardBg);

  const cssVars = {
    ...boardTheme,
    '--board-bg': boardBg,
    '--grid-line': gridLineColor,
    '--cell-hover': cellHover,
    '--x-color': resolvedXColor,
    '--o-color': resolvedOColor,
  } as React.CSSProperties;

  return (
    <div
      style={cssVars}
      className={`themed-board mx-auto w-full max-w-[540px] transition-colors duration-200 ${
        hasBoardSurface ? 'rounded-2xl border border-black/5 p-3 shadow-sm sm:p-4' : 'p-1'
      }`}
    >
      <div className="relative aspect-square w-full">
        {/* Macro 3x3 Crosshatch Grid Lines + Winning Macro Strikethrough */}
        <svg
          viewBox="0 0 300 300"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          aria-hidden="true"
        >
          <line x1="100" y1="6" x2="100" y2="294" stroke={gridLineColor} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="200" y1="6" x2="200" y2="294" stroke={gridLineColor} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="6" y1="100" x2="294" y2="100" stroke={gridLineColor} strokeWidth="4.5" strokeLinecap="round" />
          <line x1="6" y1="200" x2="294" y2="200" stroke={gridLineColor} strokeWidth="4.5" strokeLinecap="round" />

          {strikeCoords && (
            <line
              x1={strikeCoords.x1}
              y1={strikeCoords.y1}
              x2={strikeCoords.x2}
              y2={strikeCoords.y2}
              stroke={strikeColor}
              strokeWidth="8"
              strokeLinecap="round"
              className="animate-strike-draw"
            />
          )}
        </svg>

        <div className="relative z-10 grid h-full w-full grid-cols-3 grid-rows-3 gap-2 p-1 sm:gap-3 sm:p-1.5">
          {state.boards.map((subBoard, boardIdx) => {
            const macroOwner = state.macroBoard[boardIdx];
            const isTargetBoard =
              macroOwner === null &&
              (state.activeBoard === null || state.activeBoard === boardIdx);
            const isMacroWin = macroWinSet.has(boardIdx);

            return (
              <div
                key={boardIdx}
                className={`relative rounded-xl p-1.5 transition-all duration-150 sm:p-2 ${
                  isMacroWin
                    ? macroWinnerIdx === 1
                      ? 'bg-orange-500/10 ring-2 ring-orange-400'
                      : 'bg-teal-500/10 ring-2 ring-teal-500'
                    : isTargetBoard && canInteract
                      ? state.currentTurn === 1
                        ? 'bg-orange-500/[0.06] ring-2 ring-orange-400/70'
                        : 'bg-teal-500/[0.06] ring-2 ring-teal-500/70'
                      : ''
                }`}
              >
                {/* Sub-board Crosshatch Grid */}
                <svg
                  viewBox="0 0 90 90"
                  className="pointer-events-none absolute inset-1.5 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)] opacity-60 sm:inset-2 sm:h-[calc(100%-1rem)] sm:w-[calc(100%-1rem)]"
                  aria-hidden="true"
                >
                  <line x1="30" y1="3" x2="30" y2="87" stroke={gridLineColor} strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="60" y1="3" x2="60" y2="87" stroke={gridLineColor} strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="3" y1="30" x2="87" y2="30" stroke={gridLineColor} strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="3" y1="60" x2="87" y2="60" stroke={gridLineColor} strokeWidth="2.2" strokeLinecap="round" />
                </svg>

                <div className="relative z-10 grid h-full w-full grid-cols-3 grid-rows-3">
                  {subBoard.map((cellVal: PlayerIndex | null, cellIdx: number) => {
                    const isLast =
                      state.lastMove?.board === boardIdx && state.lastMove?.cell === cellIdx;
                    const disabled = !canInteract || !isTargetBoard || cellVal !== null;

                    return (
                      <button
                        key={cellIdx}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectMove({ board: boardIdx, cell: cellIdx })}
                        aria-label={`Board ${boardIdx + 1} Cell ${cellIdx + 1}`}
                        className={`relative flex items-center justify-center rounded transition-transform duration-150 focus:outline-none ${
                          !disabled ? 'cursor-pointer active:scale-95' : 'cursor-default'
                        } ${isLast ? 'bg-teal-500/[0.06]' : ''}`}
                      >
                        {cellVal === 0 && (
                          <svg viewBox="0 0 100 100" className="animate-mark-pop h-[66%] w-[66%]">
                            <path
                              d="M25 25L75 75M75 25L25 75"
                              stroke={resolvedXColor}
                              strokeWidth="14"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}
                        {cellVal === 1 && (
                          <svg viewBox="0 0 100 100" className="animate-mark-pop h-[66%] w-[66%]">
                            <circle
                              cx="50"
                              cy="50"
                              r="26"
                              fill="none"
                              stroke={resolvedOColor}
                              strokeWidth="13.5"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>

                {macroOwner !== null && (
                  <div
                    style={{ backgroundColor: overlayBg }}
                    className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl backdrop-blur-[1px]"
                  >
                    {macroOwner === 0 && (
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-[62%] w-[62%]">
                        <path
                          d="M23 23L77 77M77 23L23 77"
                          stroke={resolvedXColor}
                          strokeWidth="13"
                          strokeLinecap="round"
                        />
                      </svg>
                    )}
                    {macroOwner === 1 && (
                      <svg viewBox="0 0 100 100" className="animate-mark-pop h-[62%] w-[62%]">
                        <circle
                          cx="50"
                          cy="50"
                          r="27"
                          fill="none"
                          stroke={resolvedOColor}
                          strokeWidth="12.5"
                        />
                      </svg>
                    )}
                    {macroOwner === 'draw' && (
                      <span
                        className={`text-sm font-black uppercase tracking-wider sm:text-base ${
                          darkSurface ? 'text-white' : 'text-slate-600'
                        }`}
                      >
                        Tie
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
