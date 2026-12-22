import { BotDifficulty, IGameEngine, MatchOutcome, PlayerIndex, ValidationResult } from './types';

export interface ClassicTTTState {
  board: (PlayerIndex | null)[];
  currentTurn: PlayerIndex;
  moveCount: number;
  lastMove?: { cell: number };
}

export interface ClassicTTTMove {
  cell: number;
}

const WIN_LINES: readonly number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateBoardWinner(board: (PlayerIndex | null)[]): {
  winner: PlayerIndex | null;
  line?: number[];
  isDraw: boolean;
} {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line, isDraw: false };
    }
  }
  const isDraw = board.every((cell) => cell !== null);
  return { winner: null, isDraw };
}

function getAvailableCells(board: (PlayerIndex | null)[]): number[] {
  const cells: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) cells.push(i);
  }
  return cells;
}

function heuristicEval(board: (PlayerIndex | null)[], aiPlayer: PlayerIndex): number {
  const humanPlayer: PlayerIndex = aiPlayer === 0 ? 1 : 0;
  let score = 0;
  for (const [a, b, c] of WIN_LINES) {
    const line = [board[a], board[b], board[c]];
    const aiCount = line.filter((v) => v === aiPlayer).length;
    const huCount = line.filter((v) => v === humanPlayer).length;
    if (aiCount > 0 && huCount === 0) {
      score += aiCount === 2 ? 5 : 1;
    } else if (huCount > 0 && aiCount === 0) {
      score -= huCount === 2 ? 5 : 1;
    }
  }
  if (board[4] === aiPlayer) score += 2;
  else if (board[4] === humanPlayer) score -= 2;
  return score;
}

function minimaxAlphaBeta(
  board: (PlayerIndex | null)[],
  depth: number,
  maxDepth: number,
  isMaximizing: boolean,
  alpha: number,
  beta: number,
  aiPlayer: PlayerIndex
): number {
  const humanPlayer: PlayerIndex = aiPlayer === 0 ? 1 : 0;
  const { winner, isDraw } = evaluateBoardWinner(board);

  if (winner === aiPlayer) return 100 - depth;
  if (winner === humanPlayer) return depth - 100;
  if (isDraw) return 0;
  if (depth >= maxDepth) return heuristicEval(board, aiPlayer);

  const available = getAvailableCells(board);

  if (isMaximizing) {
    let best = -Infinity;
    for (const cell of available) {
      board[cell] = aiPlayer;
      const val = minimaxAlphaBeta(board, depth + 1, maxDepth, false, alpha, beta, aiPlayer);
      board[cell] = null;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const cell of available) {
      board[cell] = humanPlayer;
      const val = minimaxAlphaBeta(board, depth + 1, maxDepth, true, alpha, beta, aiPlayer);
      board[cell] = null;
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export class ClassicTicTacToeEngine implements IGameEngine<ClassicTTTState, ClassicTTTMove> {
  readonly gameSlug = 'tictactoe';
  readonly displayName = 'Classic 3×3 Tic-Tac-Toe';
  readonly description = 'Fast-paced 3×3 tactical duel with zero-margin Minimax AI and ranked Elo ladders.';
  readonly minMovesForWin = 5;

  getInitialState(): ClassicTTTState {
    return {
      board: Array<PlayerIndex | null>(9).fill(null),
      currentTurn: 0,
      moveCount: 0,
    };
  }

  validateMove(state: ClassicTTTState, move: ClassicTTTMove, playerIndex: PlayerIndex): ValidationResult {
    if (this.checkOutcome(state).status !== 'ongoing') {
      return { valid: false, reason: 'Match has already ended' };
    }
    if (state.currentTurn !== playerIndex) {
      return { valid: false, reason: 'Not your turn' };
    }
    if (!Number.isInteger(move?.cell) || move.cell < 0 || move.cell > 8) {
      return { valid: false, reason: 'Cell index must be between 0 and 8' };
    }
    if (state.board[move.cell] !== null) {
      return { valid: false, reason: 'Cell is already occupied' };
    }
    return { valid: true };
  }

  applyMove(state: ClassicTTTState, move: ClassicTTTMove, playerIndex: PlayerIndex): ClassicTTTState {
    const check = this.validateMove(state, move, playerIndex);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Invalid move');
    }
    const nextBoard = [...state.board];
    nextBoard[move.cell] = playerIndex;
    return {
      board: nextBoard,
      currentTurn: playerIndex === 0 ? 1 : 0,
      moveCount: state.moveCount + 1,
      lastMove: { cell: move.cell },
    };
  }

  checkOutcome(state: ClassicTTTState): MatchOutcome {
    const { winner, line, isDraw } = evaluateBoardWinner(state.board);
    if (winner !== null) {
      return {
        status: 'win',
        winner,
        winningLine: { cells: line },
      };
    }
    if (isDraw) {
      return { status: 'draw', winner: null };
    }
    return { status: 'ongoing', winner: null };
  }

  getBotMove(state: ClassicTTTState, difficulty: BotDifficulty): ClassicTTTMove {
    const available = getAvailableCells(state.board);
    if (available.length === 0) {
      throw new Error('No valid moves remaining');
    }

    const aiPlayer = state.currentTurn;
    const humanPlayer: PlayerIndex = aiPlayer === 0 ? 1 : 0;

    if (difficulty === 'easy') {
      // Easy: 70% random blunder mix, 30% take immediate win or block
      if (Math.random() < 0.7) {
        return { cell: available[Math.floor(Math.random() * available.length)] };
      }
      for (const cell of available) {
        const copy = [...state.board];
        copy[cell] = aiPlayer;
        if (evaluateBoardWinner(copy).winner === aiPlayer) return { cell };
      }
      for (const cell of available) {
        const copy = [...state.board];
        copy[cell] = humanPlayer;
        if (evaluateBoardWinner(copy).winner === humanPlayer) return { cell };
      }
      return { cell: available[Math.floor(Math.random() * available.length)] };
    }

    // Medium = depth-limited (depth 2); Hard = full unbeatable optimal (depth 9)
    const maxDepth = difficulty === 'medium' ? 2 : 9;

    // Slight optimization on empty board for Hard: pick center or corners randomly
    if (difficulty === 'hard' && state.moveCount === 0) {
      const openings = [0, 2, 4, 6, 8];
      return { cell: openings[Math.floor(Math.random() * openings.length)] };
    }

    const boardCopy = [...state.board];
    let bestScore = -Infinity;
    let bestCells: number[] = [];

    for (const cell of available) {
      boardCopy[cell] = aiPlayer;
      const score = minimaxAlphaBeta(boardCopy, 0, maxDepth, false, -Infinity, Infinity, aiPlayer);
      boardCopy[cell] = null;

      if (score > bestScore) {
        bestScore = score;
        bestCells = [cell];
      } else if (score === bestScore) {
        bestCells.push(cell);
      }
    }

    const chosen = bestCells[Math.floor(Math.random() * bestCells.length)];
    return { cell: chosen };
  }
}
