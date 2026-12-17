import { BotDifficulty, IGameEngine, MatchOutcome, PlayerIndex, ValidationResult } from './types';

export interface UltimateTTTState {
  boards: (PlayerIndex | null)[][];
  macroBoard: (PlayerIndex | 'draw' | null)[];
  activeBoard: number | null;
  currentTurn: PlayerIndex;
  moveCount: number;
  lastMove?: { board: number; cell: number };
}

export interface UltimateTTTMove {
  board: number;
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

const MACRO_WEIGHTS = [140, 100, 140, 100, 220, 100, 140, 100, 140];

function checkMiniBoardStatus(board: (PlayerIndex | null)[]): PlayerIndex | 'draw' | null {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every((cell) => cell !== null)) {
    return 'draw';
  }
  return null;
}

function checkMacroOutcome(macro: (PlayerIndex | 'draw' | null)[]): MatchOutcome {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const va = macro[a];
    if ((va === 0 || va === 1) && va === macro[b] && va === macro[c]) {
      return {
        status: 'win',
        winner: va,
        winningLine: { macroLine: line },
      };
    }
  }
  if (macro.every((cell) => cell !== null)) {
    return { status: 'draw', winner: null };
  }
  return { status: 'ongoing', winner: null };
}

function getLegalMoves(state: UltimateTTTState): UltimateTTTMove[] {
  const moves: UltimateTTTMove[] = [];
  if (state.activeBoard !== null && state.macroBoard[state.activeBoard] === null) {
    const b = state.activeBoard;
    const sub = state.boards[b];
    for (let c = 0; c < 9; c++) {
      if (sub[c] === null) moves.push({ board: b, cell: c });
    }
    return moves;
  }

  for (let b = 0; b < 9; b++) {
    if (state.macroBoard[b] !== null) continue;
    const sub = state.boards[b];
    for (let c = 0; c < 9; c++) {
      if (sub[c] === null) moves.push({ board: b, cell: c });
    }
  }
  return moves;
}

function evaluateUltimateHeuristic(state: UltimateTTTState, aiPlayer: PlayerIndex): number {
  const humanPlayer: PlayerIndex = aiPlayer === 0 ? 1 : 0;
  let score = 0;

  // 1. Macro board control
  for (let b = 0; b < 9; b++) {
    const owner = state.macroBoard[b];
    if (owner === aiPlayer) score += 850 + MACRO_WEIGHTS[b];
    else if (owner === humanPlayer) score -= 850 + MACRO_WEIGHTS[b];
  }

  // 2. Macro two-in-a-row threats
  for (const [a, b, c] of WIN_LINES) {
    const line = [state.macroBoard[a], state.macroBoard[b], state.macroBoard[c]];
    const aiCount = line.filter((v) => v === aiPlayer).length;
    const huCount = line.filter((v) => v === humanPlayer).length;
    const drawCount = line.filter((v) => v === 'draw').length;
    if (drawCount === 0) {
      if (aiCount === 2 && huCount === 0) score += 520;
      else if (huCount === 2 && aiCount === 0) score -= 520;
      else if (aiCount === 1 && huCount === 0) score += 90;
      else if (huCount === 1 && aiCount === 0) score -= 90;
    }
  }

  // 3. Local board progress on undecided sub-boards
  for (let b = 0; b < 9; b++) {
    if (state.macroBoard[b] !== null) continue;
    const sub = state.boards[b];
    const weight = MACRO_WEIGHTS[b] / 120;

    for (const [x, y, z] of WIN_LINES) {
      const vals = [sub[x], sub[y], sub[z]];
      const aiCount = vals.filter((v) => v === aiPlayer).length;
      const huCount = vals.filter((v) => v === humanPlayer).length;
      if (aiCount === 2 && huCount === 0) score += 48 * weight;
      else if (huCount === 2 && aiCount === 0) score -= 48 * weight;
      else if (aiCount === 1 && huCount === 0) score += 8 * weight;
      else if (huCount === 1 && aiCount === 0) score -= 8 * weight;
    }

    if (sub[4] === aiPlayer) score += 16 * weight;
    else if (sub[4] === humanPlayer) score -= 16 * weight;
  }

  // 4. Penalty for giving the active player a free-choice move
  if (state.activeBoard === null) {
    score += state.currentTurn === aiPlayer ? 110 : -110;
  }

  return score;
}

interface SearchBudget {
  nodes: number;
  maxNodes: number;
}

function orderMoves(state: UltimateTTTState, moves: UltimateTTTMove[], player: PlayerIndex): UltimateTTTMove[] {
  if (moves.length <= 2) return moves;
  const scored = moves.map((m) => {
    let priority = 0;
    const sub = state.boards[m.board];
    // Immediate sub-board win check
    sub[m.cell] = player;
    if (checkMiniBoardStatus(sub) === player) priority += 100;
    sub[m.cell] = null;

    // Avoid sending opponent to an already finished board (free choice)
    if (state.macroBoard[m.cell] !== null) priority -= 40;
    if (m.cell === 4) priority += 10;
    if (m.board === 4) priority += 8;
    return { m, priority };
  });
  scored.sort((a, b) => b.priority - a.priority);
  return scored.map((s) => s.m);
}

function alphaBetaUltimate(
  state: UltimateTTTState,
  depth: number,
  maxDepth: number,
  alpha: number,
  beta: number,
  aiPlayer: PlayerIndex,
  engine: UltimateTicTacToeEngine,
  budget: SearchBudget
): number {
  budget.nodes++;
  const outcome = checkMacroOutcome(state.macroBoard);
  if (outcome.status === 'win') {
    return outcome.winner === aiPlayer ? 100000 - depth : depth - 100000;
  }
  if (outcome.status === 'draw') {
    return 0;
  }
  if (depth >= maxDepth || budget.nodes >= budget.maxNodes) {
    return evaluateUltimateHeuristic(state, aiPlayer);
  }

  const isMax = state.currentTurn === aiPlayer;
  const moves = orderMoves(state, getLegalMoves(state), state.currentTurn);

  if (isMax) {
    let best = -Infinity;
    for (const move of moves) {
      const nextState = engine.applyMove(state, move, state.currentTurn);
      const val = alphaBetaUltimate(nextState, depth + 1, maxDepth, alpha, beta, aiPlayer, engine, budget);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha || budget.nodes >= budget.maxNodes) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      const nextState = engine.applyMove(state, move, state.currentTurn);
      const val = alphaBetaUltimate(nextState, depth + 1, maxDepth, alpha, beta, aiPlayer, engine, budget);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha || budget.nodes >= budget.maxNodes) break;
    }
    return best;
  }
}

export class UltimateTicTacToeEngine implements IGameEngine<UltimateTTTState, UltimateTTTMove> {
  readonly gameSlug = 'ultimate-ttt';
  readonly displayName = 'Ultimate 9×9 Tic-Tac-Toe';
  readonly description = '9 interconnected 3×3 boards where every placement dictates your opponent’s next arena.';
  readonly minMovesForWin = 17;

  getInitialState(): UltimateTTTState {
    return {
      boards: Array.from({ length: 9 }, () => Array<PlayerIndex | null>(9).fill(null)),
      macroBoard: Array<PlayerIndex | 'draw' | null>(9).fill(null),
      activeBoard: null,
      currentTurn: 0,
      moveCount: 0,
    };
  }

  validateMove(state: UltimateTTTState, move: UltimateTTTMove, playerIndex: PlayerIndex): ValidationResult {
    if (this.checkOutcome(state).status !== 'ongoing') {
      return { valid: false, reason: 'Match has already ended' };
    }
    if (state.currentTurn !== playerIndex) {
      return { valid: false, reason: 'Not your turn' };
    }
    if (
      !Number.isInteger(move?.board) ||
      !Number.isInteger(move?.cell) ||
      move.board < 0 ||
      move.board > 8 ||
      move.cell < 0 ||
      move.cell > 8
    ) {
      return { valid: false, reason: 'Board and cell indices must be between 0 and 8' };
    }
    if (state.activeBoard !== null && state.macroBoard[state.activeBoard] === null && move.board !== state.activeBoard) {
      return { valid: false, reason: `Must play in sub-board #${state.activeBoard + 1}` };
    }
    if (state.macroBoard[move.board] !== null) {
      return { valid: false, reason: 'Target sub-board is already decided' };
    }
    if (state.boards[move.board][move.cell] !== null) {
      return { valid: false, reason: 'Cell is already occupied' };
    }
    return { valid: true };
  }

  applyMove(state: UltimateTTTState, move: UltimateTTTMove, playerIndex: PlayerIndex): UltimateTTTState {
    const check = this.validateMove(state, move, playerIndex);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Invalid move');
    }

    const nextBoards = state.boards.map((sub, idx) => (idx === move.board ? [...sub] : sub));
    nextBoards[move.board][move.cell] = playerIndex;

    const nextMacro = [...state.macroBoard];
    nextMacro[move.board] = checkMiniBoardStatus(nextBoards[move.board]);

    // Free-choice rule if sent to a finished sub-board
    const nextActiveBoard = nextMacro[move.cell] === null ? move.cell : null;

    return {
      boards: nextBoards,
      macroBoard: nextMacro,
      activeBoard: nextActiveBoard,
      currentTurn: playerIndex === 0 ? 1 : 0,
      moveCount: state.moveCount + 1,
      lastMove: { board: move.board, cell: move.cell },
    };
  }

  checkOutcome(state: UltimateTTTState): MatchOutcome {
    return checkMacroOutcome(state.macroBoard);
  }

  getBotMove(state: UltimateTTTState, difficulty: BotDifficulty): UltimateTTTMove {
    const legalMoves = getLegalMoves(state);
    if (legalMoves.length === 0) {
      throw new Error('No legal moves remaining');
    }

    if (difficulty === 'easy') {
      if (Math.random() < 0.65) {
        return legalMoves[Math.floor(Math.random() * legalMoves.length)];
      }
      // Greedy 1-ply
      const ordered = orderMoves(state, legalMoves, state.currentTurn);
      return ordered[0];
    }

    const aiPlayer = state.currentTurn;
    const isFreeChoice = legalMoves.length > 18;
    const maxDepth = difficulty === 'medium' ? 2 : isFreeChoice ? 3 : 4;
    const budget: SearchBudget = { nodes: 0, maxNodes: difficulty === 'medium' ? 1200 : 5000 };

    const candidates = orderMoves(state, legalMoves, aiPlayer);
    let bestScore = -Infinity;
    let bestMoves: UltimateTTTMove[] = [];

    for (const move of candidates) {
      const next = this.applyMove(state, move, aiPlayer);
      const score = alphaBetaUltimate(next, 1, maxDepth, -Infinity, Infinity, aiPlayer, this, budget);
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
      if (budget.nodes >= budget.maxNodes) break;
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }
}
