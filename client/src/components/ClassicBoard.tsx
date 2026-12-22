import React from 'react';
import { ClassicTTTState } from '../engine/tictactoe';
import { PlayerIndex, WinningLine } from '../engine/types';
import { DEFAULT_THEME_TOKENS, ThemeTokens } from '../types/platform';

interface ClassicBoardProps {
  state: ClassicTTTState;
  canInteract: boolean;
  onSelectCell: (cell: number) => void;
  boardTheme?: ThemeTokens;
  xColor?: string;
  oColor?: string;
  winningLine?: WinningLine;
}

function getStrikethroughCoords(cells: number[]): { x1: number; y1: number; x2: number; y2: number } | null {
  if (cells.length < 3) return null;
  const first = cells[0];
  const last = cells[cells.length - 1];
  const c1 = (first % 3) * 100 + 50;
  const r1 = Math.floor(first / 3) * 100 + 50;
  const c2 = (last % 3) * 100 + 50;
  const r2 = Math.floor(last / 3) * 100 + 50;

  const dx = c2 - c1;
  const dy = r2 - r1;
  const len = Math.hypot(dx, dy) || 1;
  const ext = 34;
  return {
    x1: c1 - (dx / len) * ext,
    y1: r1 - (dy / len) * ext,
    x2: c2 + (dx / len) * ext,
    y2: r2 + (dy / len) * ext,
  };
}

export const ClassicBoard: React.FC<ClassicBoardProps> = ({
  state,
  canInteract,
  onSelectCell,
  boardTheme = DEFAULT_THEME_TOKENS,
  xColor,
  oColor,
  winningLine,
}) => {
  const resolvedXColor = xColor || boardTheme['--x-color'] || '#0d9488';
  const resolvedOColor = oColor || boardTheme['--o-color'] || '#f97316';
  const gridLineColor = boardTheme['--grid-line'] || boardTheme['--cell-border'] || '#14b8a6';
  const boardBg = boardTheme['--board-bg'] || 'transparent';
  const cellHover = boardTheme['--cell-hover'] || 'rgba(20, 184, 166, 0.09)';

  const winCells = winningLine?.cells;
  const winSet = new Set(winCells ?? []);
  const winnerIdx =
    winCells && winCells.length >= 3 ? state.board[winCells[0]] : null;
  const strikeCoords = winCells ? getStrikethroughCoords(winCells) : null;
  const strikeColor = winnerIdx === 1 ? resolvedOColor : resolvedXColor;
  const hasBoardSurface = boardBg !== 'transparent';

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
      className={`themed-board mx-auto w-full max-w-[340px] transition-colors duration-200 sm:max-w-[360px] ${
        hasBoardSurface ? 'rounded-2xl border border-black/5 p-4 shadow-sm sm:p-5' : 'p-1'
      }`}
    >
      <div className="relative aspect-square w-full">
        {/* Clean Crosshatch Grid Lines + Animated Winning Strikethrough */}
        <svg
          viewBox="0 0 300 300"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <line
            x1="100"
            y1="10"
            x2="100"
            y2="290"
            stroke={gridLineColor}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <line
            x1="200"
            y1="10"
            x2="200"
            y2="290"
            stroke={gridLineColor}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <line
            x1="10"
            y1="100"
            x2="290"
            y2="100"
            stroke={gridLineColor}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <line
            x1="10"
            y1="200"
            x2="290"
            y2="200"
            stroke={gridLineColor}
            strokeWidth="7"
            strokeLinecap="round"
          />

          {strikeCoords && (
            <line
              x1={strikeCoords.x1}
              y1={strikeCoords.y1}
              x2={strikeCoords.x2}
              y2={strikeCoords.y2}
              stroke={strikeColor}
              strokeWidth="9"
              strokeLinecap="round"
              className="animate-strike-draw"
            />
          )}
        </svg>

        {/* 3x3 Interactive Cells (no individual cell cards) */}
        <div className="relative z-10 grid h-full w-full grid-cols-3 grid-rows-3">
          {state.board.map((cellVal: PlayerIndex | null, idx: number) => {
            const isWinCell = winSet.has(idx);
            const isLastMove = state.lastMove?.cell === idx;
            const disabled = !canInteract || cellVal !== null;
            const winTint = isWinCell
              ? winnerIdx === 1
                ? 'rgba(249, 115, 22, 0.13)'
                : 'rgba(13, 148, 136, 0.13)'
              : undefined;

            return (
              <button
                key={idx}
                type="button"
                disabled={disabled}
                onClick={() => onSelectCell(idx)}
                aria-label={`Cell ${idx + 1}`}
                style={winTint ? { backgroundColor: winTint } : undefined}
                className={`relative flex items-center justify-center rounded-xl transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 ${
                  !disabled ? 'cursor-pointer active:scale-95' : 'cursor-default'
                }`}
              >
                {cellVal === 0 && (
                  <svg
                    viewBox="0 0 100 100"
                    className="animate-mark-pop h-[64%] w-[64%]"
                    aria-label="X"
                  >
                    <path
                      d="M25 25L75 75M75 25L25 75"
                      stroke={resolvedXColor}
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                {cellVal === 1 && (
                  <svg
                    viewBox="0 0 100 100"
                    className="animate-mark-pop h-[64%] w-[64%]"
                    aria-label="O"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="26"
                      fill="none"
                      stroke={resolvedOColor}
                      strokeWidth="11.5"
                    />
                  </svg>
                )}
                {isLastMove && !winCells && (
                  <span
                    className="pointer-events-none absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full opacity-75"
                    style={{ backgroundColor: cellVal === 0 ? resolvedXColor : resolvedOColor }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
