import { ClassicTicTacToeEngine } from './tictactoe';
import { IGameEngine } from './types';
import { UltimateTicTacToeEngine } from './ultimateTtt';

export interface GameCatalogEntry {
  gameSlug: string;
  displayName: string;
  description: string;
  status: 'playable' | 'coming_soon';
  badge: string;
}

const classicEngine = new ClassicTicTacToeEngine();
const ultimateEngine = new UltimateTicTacToeEngine();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_REGISTRY: Record<string, IGameEngine<any, any>> = {
  [classicEngine.gameSlug]: classicEngine,
  [ultimateEngine.gameSlug]: ultimateEngine,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getGameEngine(slug: string): IGameEngine<any, any> | null {
  return GAME_REGISTRY[slug] ?? null;
}

export function listPlayableGames(): GameCatalogEntry[] {
  return Object.values(GAME_REGISTRY).map((engine) => ({
    gameSlug: engine.gameSlug,
    displayName: engine.displayName,
    description: engine.description,
    status: 'playable',
    badge: engine.gameSlug === 'ultimate-ttt' ? '9×9 Strategy' : '3×3 Classic',
  }));
}

export const COMING_SOON_GAMES: GameCatalogEntry[] = [
  {
    gameSlug: 'connect-4',
    displayName: 'Connect 4',
    description: 'Vertical 7×6 gravity column battles using the unified Elo & Gold economy.',
    status: 'coming_soon',
    badge: 'Coming Soon',
  },
  {
    gameSlug: 'dots-and-boxes',
    displayName: 'Dots & Boxes',
    description: 'Territory-claiming chain reaction duels over modular grids.',
    status: 'coming_soon',
    badge: 'Coming Soon',
  },
  {
    gameSlug: 'reversi',
    displayName: 'Reversi',
    description: '8×8 flanking disc control with corner-lock tactical mastery.',
    status: 'coming_soon',
    badge: 'Coming Soon',
  },
];
