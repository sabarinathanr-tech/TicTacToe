export type PlayerIndex = 0 | 1;

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface WinningLine {
  cells?: number[];
  board?: number;
  macroLine?: number[];
}

export interface MatchOutcome {
  status: 'ongoing' | 'win' | 'draw';
  winner: PlayerIndex | null;
  winningLine?: WinningLine;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export interface IGameEngine<TState = unknown, TMove = unknown> {
  readonly gameSlug: string;
  readonly displayName: string;
  readonly description: string;
  readonly minMovesForWin: number;

  getInitialState(): TState;
  validateMove(state: TState, move: TMove, playerIndex: PlayerIndex): ValidationResult;
  applyMove(state: TState, move: TMove, playerIndex: PlayerIndex): TState;
  checkOutcome(state: TState): MatchOutcome;
  getBotMove(state: TState, difficulty: BotDifficulty): TMove;
}
