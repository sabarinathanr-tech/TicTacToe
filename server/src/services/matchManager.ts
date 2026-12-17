import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import { getGameEngine } from '../engine/registry';
import { BotDifficulty, MatchOutcome, PlayerIndex } from '../engine/types';
import {
  getBotVirtualElo,
  MatchMode,
  PersistedPlayerReward,
  PersistMatchOutcomeParams,
  settlePlayerMatchReward,
} from './rewardCalculator';
import { DEFAULT_THEME_TOKENS, PlayerSessionProfile } from './supabase';

const TURN_DURATION_MS = 20_000;
const RECONNECT_GRACE_MS = 20_000;
const CUSTOM_ROOM_TTL_MS = 15 * 60_000;
const CUSTOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_BOT_DIFFICULTIES = new Set<BotDifficulty>(['easy', 'medium', 'hard']);

export interface MatchPlayer {
  userId: string;
  socketId: string | null;
  username: string;
  avatarUrl: string | null;
  elo: number;
  isBot: boolean;
  connected: boolean;
  themeTokens: Record<string, string>;
  turnTimesMs: number[];
  graceTimer: NodeJS.Timeout | null;
}

export interface MoveRecord {
  moveNumber: number;
  playerIndex: PlayerIndex;
  move: unknown;
  elapsedMs: number;
}

interface ActiveMatch {
  id: string;
  gameSlug: string;
  mode: MatchMode;
  botDifficulty?: BotDifficulty;
  state: unknown;
  players: [MatchPlayer, MatchPlayer];
  moveHistory: MoveRecord[];
  turnStartedAt: number;
  turnDeadline: number;
  pausedTurnRemainingMs: number | null;
  turnTimer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
  settled: boolean;
}

interface QueueEntry {
  userId: string;
  socketId: string;
  gameSlug: string;
  username: string;
  avatarUrl: string | null;
  elo: number;
  themeTokens: Record<string, string>;
  joinedAt: number;
}

interface WaitingCustomRoom {
  roomCode: string;
  gameSlug: string;
  host: {
    userId: string;
    socketId: string;
    username: string;
    avatarUrl: string | null;
    elo: number;
    themeTokens: Record<string, string>;
  };
  createdAt: number;
}

export interface MatchSnapshot {
  matchId: string;
  gameSlug: string;
  mode: MatchMode;
  botDifficulty?: BotDifficulty;
  state: unknown;
  players: Array<{
    userId: string;
    username: string;
    avatarUrl: string | null;
    elo: number;
    isBot: boolean;
    connected: boolean;
    themeTokens: Record<string, string>;
  }>;
  myPlayerIndex: PlayerIndex;
  turnDeadline: number;
  serverTime: number;
  isPaused: boolean;
  moveHistory: MoveRecord[];
}

export interface MatchManagerOptions {
  turnDurationMs?: number;
  reconnectGraceMs?: number;
  botMoveDelayMs?: number;
  settleReward?: (params: PersistMatchOutcomeParams) => Promise<PersistedPlayerReward>;
}

export class MatchManager {
  private io: Server;
  private matches = new Map<string, ActiveMatch>();
  private userActiveMatch = new Map<string, string>();
  private userSockets = new Map<string, string>(); // userId -> active socketId
  private rankedQueue = new Map<string, QueueEntry>(); // keyed by userId
  private customRooms = new Map<string, WaitingCustomRoom>(); // keyed by roomCode
  private userCustomRoom = new Map<string, string>(); // userId -> roomCode
  private matchmakerInterval: NodeJS.Timeout;

  private turnDurationMs: number;
  private reconnectGraceMs: number;
  private botMoveDelayMs: number;
  private settleReward: (params: PersistMatchOutcomeParams) => Promise<PersistedPlayerReward>;

  constructor(io: Server, options: MatchManagerOptions = {}) {
    this.io = io;
    this.turnDurationMs = options.turnDurationMs ?? TURN_DURATION_MS;
    this.reconnectGraceMs = options.reconnectGraceMs ?? RECONNECT_GRACE_MS;
    this.botMoveDelayMs = options.botMoveDelayMs ?? 360;
    this.settleReward = options.settleReward ?? ((params) => settlePlayerMatchReward(params));
    this.matchmakerInterval = setInterval(() => this.tickMaintenance(), 1000);
    this.matchmakerInterval.unref();
  }

  public dispose(): void {
    clearInterval(this.matchmakerInterval);
    for (const match of this.matches.values()) {
      if (match.turnTimer) clearTimeout(match.turnTimer);
      if (match.botTimer) clearTimeout(match.botTimer);
      for (const p of match.players) {
        if (p.graceTimer) clearTimeout(p.graceTimer);
      }
    }
    this.matches.clear();
    this.userActiveMatch.clear();
    this.userSockets.clear();
    this.rankedQueue.clear();
    this.customRooms.clear();
    this.userCustomRoom.clear();
  }

  private roomChannel(matchId: string): string {
    return `match:${matchId}`;
  }

  public getActiveMatchCount(): number {
    return this.matches.size;
  }

  public getRankedQueueSize(): number {
    return this.rankedQueue.size;
  }

  public handleSocketConnect(socket: Socket, profile: PlayerSessionProfile): void {
    const previousSocketId = this.userSockets.get(profile.userId);
    this.userSockets.set(profile.userId, socket.id);

    // Supersede older tab/socket cleanly without triggering false disconnect penalties
    if (previousSocketId && previousSocketId !== socket.id) {
      const oldSock = this.io.sockets.sockets.get(previousSocketId);
      if (oldSock) {
        oldSock.emit('session_replaced', { reason: 'Connected from a newer session' });
        oldSock.disconnect(true);
      }
    }

    const activeMatchId = this.userActiveMatch.get(profile.userId);
    if (!activeMatchId) {
      socket.emit('no_active_match');
      return;
    }

    const match = this.matches.get(activeMatchId);
    if (!match || match.settled) {
      this.userActiveMatch.delete(profile.userId);
      socket.emit('no_active_match');
      return;
    }

    const playerIdx = match.players.findIndex((p) => p.userId === profile.userId) as PlayerIndex | -1;
    if (playerIdx === -1) {
      socket.emit('no_active_match');
      return;
    }

    const player = match.players[playerIdx];
    if (player.graceTimer) {
      clearTimeout(player.graceTimer);
      player.graceTimer = null;
    }

    player.socketId = socket.id;
    player.connected = true;
    void socket.join(this.roomChannel(match.id));

    const allHumansConnected = match.players.every((p) => p.isBot || p.connected);
    if (allHumansConnected && match.pausedTurnRemainingMs !== null) {
      const remaining = match.pausedTurnRemainingMs;
      match.pausedTurnRemainingMs = null;
      this.startTurnTimer(match, remaining);

      // Resume bot move if it was the bot's turn when the human disconnected
      const currentTurn = (match.state as { currentTurn: PlayerIndex }).currentTurn;
      if (match.players[currentTurn]?.isBot && !match.botTimer) {
        this.scheduleBotTurn(match, currentTurn);
      }
    }

    const snapshot = this.buildSnapshot(match, playerIdx);
    socket.emit('match_restored', snapshot);

    const opponentIdx: PlayerIndex = playerIdx === 0 ? 1 : 0;
    const opponent = match.players[opponentIdx];
    if (!opponent.isBot && opponent.socketId) {
      this.io.to(opponent.socketId).emit('opponent_reconnected', {
        matchId: match.id,
        turnDeadline: match.turnDeadline,
        serverTime: Date.now(),
        isPaused: match.pausedTurnRemainingMs !== null,
      });
    }
  }

  public handleSocketDisconnect(socket: Socket, userId: string): void {
    // Ignore stale/superseded sockets
    if (this.userSockets.get(userId) !== socket.id) {
      return;
    }
    this.userSockets.delete(userId);

    // 1. Remove from ranked queue if queued by this socket
    const queued = this.rankedQueue.get(userId);
    if (queued && queued.socketId === socket.id) {
      this.rankedQueue.delete(userId);
    }

    // 2. Remove waiting custom room if hosted by this socket
    const roomCode = this.userCustomRoom.get(userId);
    if (roomCode) {
      const room = this.customRooms.get(roomCode);
      if (room && room.host.socketId === socket.id) {
        this.customRooms.delete(roomCode);
        this.userCustomRoom.delete(userId);
      }
    }

    // 3. Check active match for 20-second reconnect grace period
    const activeMatchId = this.userActiveMatch.get(userId);
    if (!activeMatchId) return;

    const match = this.matches.get(activeMatchId);
    if (!match || match.settled) return;

    const playerIdx = match.players.findIndex((p) => p.userId === userId) as PlayerIndex | -1;
    if (playerIdx === -1) return;

    const player = match.players[playerIdx];
    if (player.socketId !== socket.id) return;

    player.connected = false;
    player.socketId = null;

    // Pause turn shot clock while disconnected
    if (match.turnTimer) {
      clearTimeout(match.turnTimer);
      match.turnTimer = null;
      match.pausedTurnRemainingMs = Math.max(1500, match.turnDeadline - Date.now());
    }

    if (player.graceTimer) {
      clearTimeout(player.graceTimer);
    }

    player.graceTimer = setTimeout(() => {
      if (match.settled || player.connected) return;
      const opponent = match.players[playerIdx === 0 ? 1 : 0];
      if (!opponent.isBot && !opponent.connected) {
        void this.endMatchAsAbandoned(match);
      } else {
        void this.endMatchByForfeit(match, playerIdx, 'disconnect_timeout');
      }
    }, this.reconnectGraceMs);

    const opponent = match.players[playerIdx === 0 ? 1 : 0];
    if (!opponent.isBot && opponent.socketId) {
      this.io.to(opponent.socketId).emit('opponent_disconnected', {
        matchId: match.id,
        graceSeconds: Math.floor(this.reconnectGraceMs / 1000),
      });
    }
  }

  public joinRankedQueue(
    socket: Socket,
    profile: PlayerSessionProfile,
    gameSlug: string
  ): { ok: boolean; error?: string; elo?: number } {
    if (typeof gameSlug !== 'string' || !getGameEngine(gameSlug)) {
      return { ok: false, error: 'Unsupported game slug' };
    }
    if (this.userActiveMatch.has(profile.userId)) {
      return { ok: false, error: 'You are already in an active match' };
    }

    this.cancelPendingWaiting(profile.userId);
    const elo = profile.ratings[gameSlug] ?? 1000;

    this.rankedQueue.set(profile.userId, {
      userId: profile.userId,
      socketId: socket.id,
      gameSlug,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      elo,
      themeTokens: profile.equippedTheme,
      joinedAt: Date.now(),
    });

    return { ok: true, elo };
  }

  public leaveRankedQueue(userId: string): void {
    this.rankedQueue.delete(userId);
  }

  public createCustomRoom(
    socket: Socket,
    profile: PlayerSessionProfile,
    gameSlug: string
  ): { ok: boolean; roomCode?: string; error?: string } {
    if (typeof gameSlug !== 'string' || !getGameEngine(gameSlug)) {
      return { ok: false, error: 'Unsupported game slug' };
    }
    if (this.userActiveMatch.has(profile.userId)) {
      return { ok: false, error: 'You are already in an active match' };
    }

    this.cancelPendingWaiting(profile.userId);

    const roomCode = this.generateUniqueRoomCode();
    const elo = profile.ratings[gameSlug] ?? 1000;

    this.customRooms.set(roomCode, {
      roomCode,
      gameSlug,
      host: {
        userId: profile.userId,
        socketId: socket.id,
        username: profile.username,
        avatarUrl: profile.avatarUrl,
        elo,
        themeTokens: profile.equippedTheme,
      },
      createdAt: Date.now(),
    });
    this.userCustomRoom.set(profile.userId, roomCode);

    return { ok: true, roomCode };
  }

  public cancelCustomRoom(userId: string): void {
    const code = this.userCustomRoom.get(userId);
    if (code) {
      this.customRooms.delete(code);
      this.userCustomRoom.delete(userId);
    }
  }

  public joinCustomRoom(
    socket: Socket,
    profile: PlayerSessionProfile,
    rawCode: string
  ): { ok: boolean; error?: string } {
    if (this.userActiveMatch.has(profile.userId)) {
      return { ok: false, error: 'You are already in an active match' };
    }
    if (typeof rawCode !== 'string') {
      return { ok: false, error: 'Invalid room code format' };
    }

    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return { ok: false, error: 'Room code must be 6 alphanumeric characters' };
    }

    const room = this.customRooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room code not found or already started' };
    }
    if (room.host.userId === profile.userId) {
      return { ok: false, error: 'Cannot join your own room from the same account' };
    }

    const hostSocket = this.io.sockets.sockets.get(room.host.socketId);
    if (!hostSocket || !hostSocket.connected) {
      this.customRooms.delete(code);
      this.userCustomRoom.delete(room.host.userId);
      return { ok: false, error: 'Host disconnected before match started' };
    }

    this.cancelPendingWaiting(profile.userId);
    this.customRooms.delete(code);
    this.userCustomRoom.delete(room.host.userId);

    const joinerElo = profile.ratings[room.gameSlug] ?? 1000;

    this.startOnlineMatch(
      room.gameSlug,
      'custom',
      hostSocket,
      {
        userId: room.host.userId,
        username: room.host.username,
        avatarUrl: room.host.avatarUrl,
        elo: room.host.elo,
        themeTokens: room.host.themeTokens,
      },
      socket,
      {
        userId: profile.userId,
        username: profile.username,
        avatarUrl: profile.avatarUrl,
        elo: joinerElo,
        themeTokens: profile.equippedTheme,
      }
    );

    return { ok: true };
  }

  public startBotMatch(
    socket: Socket,
    profile: PlayerSessionProfile,
    gameSlug: string,
    difficulty: BotDifficulty
  ): { ok: boolean; error?: string } {
    if (typeof gameSlug !== 'string') {
      return { ok: false, error: 'Unsupported game slug' };
    }
    const engine = getGameEngine(gameSlug);
    if (!engine) {
      return { ok: false, error: 'Unsupported game slug' };
    }
    if (!VALID_BOT_DIFFICULTIES.has(difficulty)) {
      return { ok: false, error: 'Invalid bot difficulty' };
    }
    if (this.userActiveMatch.has(profile.userId)) {
      return { ok: false, error: 'You are already in an active match' };
    }

    this.cancelPendingWaiting(profile.userId);

    const matchId = crypto.randomUUID();
    const humanElo = profile.ratings[gameSlug] ?? 1000;
    const botElo = getBotVirtualElo(difficulty);
    const botLabel = `GridBot (${difficulty[0].toUpperCase()}${difficulty.slice(1)})`;

    const humanPlayer: MatchPlayer = {
      userId: profile.userId,
      socketId: socket.id,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      elo: humanElo,
      isBot: false,
      connected: true,
      themeTokens: profile.equippedTheme,
      turnTimesMs: [],
      graceTimer: null,
    };

    const botPlayer: MatchPlayer = {
      userId: `bot:${difficulty}`,
      socketId: null,
      username: botLabel,
      avatarUrl: null,
      elo: botElo,
      isBot: true,
      connected: true,
      themeTokens: DEFAULT_THEME_TOKENS,
      turnTimesMs: [],
      graceTimer: null,
    };

    const match: ActiveMatch = {
      id: matchId,
      gameSlug,
      mode: 'bot',
      botDifficulty: difficulty,
      state: engine.getInitialState(),
      players: [humanPlayer, botPlayer],
      moveHistory: [],
      turnStartedAt: Date.now(),
      turnDeadline: Date.now() + this.turnDurationMs,
      pausedTurnRemainingMs: null,
      turnTimer: null,
      botTimer: null,
      settled: false,
    };

    this.matches.set(matchId, match);
    this.userActiveMatch.set(profile.userId, matchId);
    void socket.join(this.roomChannel(matchId));

    this.startTurnTimer(match, this.turnDurationMs);
    socket.emit('match_found', this.buildSnapshot(match, 0));

    return { ok: true };
  }

  public async handleMakeMove(
    socket: Socket,
    userId: string,
    payload: { matchId: string; move: unknown }
  ): Promise<{ ok: boolean; error?: string }> {
    if (!payload || typeof payload !== 'object' || typeof payload.matchId !== 'string') {
      return { ok: false, error: 'Invalid move payload' };
    }

    const match = this.matches.get(payload.matchId);
    if (!match || match.settled) {
      return { ok: false, error: 'Active match not found' };
    }
    if (match.pausedTurnRemainingMs !== null) {
      return { ok: false, error: 'Match is paused waiting for opponent reconnect' };
    }

    const playerIdx = match.players.findIndex((p) => p.userId === userId) as PlayerIndex | -1;
    if (playerIdx === -1 || match.players[playerIdx].socketId !== socket.id) {
      return { ok: false, error: 'You are not an active participant in this match' };
    }

    const engine = getGameEngine(match.gameSlug);
    if (!engine) {
      return { ok: false, error: 'Game engine unavailable' };
    }

    const validation = engine.validateMove(match.state, payload.move, playerIdx);
    if (!validation.valid) {
      return { ok: false, error: validation.reason ?? 'Invalid move' };
    }

    this.applyValidatedMove(match, playerIdx, payload.move);
    return { ok: true };
  }

  public async handleForfeit(userId: string, matchId: string): Promise<void> {
    if (typeof matchId !== 'string') return;
    const match = this.matches.get(matchId);
    if (!match || match.settled) return;

    const playerIdx = match.players.findIndex((p) => p.userId === userId) as PlayerIndex | -1;
    if (playerIdx === -1) return;

    await this.endMatchByForfeit(match, playerIdx, 'forfeit');
  }

  public tickMaintenance(now: number = Date.now()): void {
    // Purge expired custom rooms
    for (const [code, room] of this.customRooms.entries()) {
      const hostSock = this.io.sockets.sockets.get(room.host.socketId);
      if (!hostSock?.connected || now - room.createdAt > CUSTOM_ROOM_TTL_MS) {
        this.customRooms.delete(code);
        if (this.userCustomRoom.get(room.host.userId) === code) {
          this.userCustomRoom.delete(room.host.userId);
        }
      }
    }

    if (this.rankedQueue.size < 2) return;

    const byGame = new Map<string, QueueEntry[]>();

    for (const entry of this.rankedQueue.values()) {
      const sock = this.io.sockets.sockets.get(entry.socketId);
      if (!sock || !sock.connected) {
        this.rankedQueue.delete(entry.userId);
        continue;
      }
      const list = byGame.get(entry.gameSlug) ?? [];
      list.push(entry);
      byGame.set(entry.gameSlug, list);
    }

    for (const [gameSlug, entries] of byGame.entries()) {
      entries.sort((a, b) => a.joinedAt - b.joinedAt);
      const matched = new Set<string>();

      for (let i = 0; i < entries.length; i++) {
        const a = entries[i];
        if (matched.has(a.userId)) continue;

        const sockA = this.io.sockets.sockets.get(a.socketId);
        if (!sockA?.connected) {
          this.rankedQueue.delete(a.userId);
          continue;
        }

        const waitSecA = Math.max(0, (now - a.joinedAt) / 1000);
        const rangeA = 150 + 50 * Math.floor(waitSecA / 5);

        for (let j = i + 1; j < entries.length; j++) {
          const b = entries[j];
          if (matched.has(b.userId) || a.userId === b.userId) continue;

          const sockB = this.io.sockets.sockets.get(b.socketId);
          if (!sockB?.connected) {
            this.rankedQueue.delete(b.userId);
            continue;
          }

          const waitSecB = Math.max(0, (now - b.joinedAt) / 1000);
          const rangeB = 150 + 50 * Math.floor(waitSecB / 5);
          const maxDiff = Math.max(rangeA, rangeB);

          if (Math.abs(a.elo - b.elo) <= maxDiff) {
            matched.add(a.userId);
            matched.add(b.userId);
            this.rankedQueue.delete(a.userId);
            this.rankedQueue.delete(b.userId);
            this.startOnlineMatch(gameSlug, 'ranked', sockA, a, sockB, b);
            break;
          }
        }
      }
    }
  }

  private cancelPendingWaiting(userId: string): void {
    this.rankedQueue.delete(userId);
    this.cancelCustomRoom(userId);
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CUSTOM_CODE_ALPHABET[crypto.randomInt(0, CUSTOM_CODE_ALPHABET.length)];
      }
      if (!this.customRooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private startOnlineMatch(
    gameSlug: string,
    mode: 'ranked' | 'custom',
    socketA: Socket,
    infoA: {
      userId: string;
      username: string;
      avatarUrl: string | null;
      elo: number;
      themeTokens: Record<string, string>;
    },
    socketB: Socket,
    infoB: {
      userId: string;
      username: string;
      avatarUrl: string | null;
      elo: number;
      themeTokens: Record<string, string>;
    }
  ): void {
    const engine = getGameEngine(gameSlug);
    if (!engine) return;

    const swap = crypto.randomInt(0, 2) === 1;
    const firstInfo = swap ? infoB : infoA;
    const firstSock = swap ? socketB : socketA;
    const secondInfo = swap ? infoA : infoB;
    const secondSock = swap ? socketA : socketB;

    const matchId = crypto.randomUUID();
    const player0: MatchPlayer = {
      userId: firstInfo.userId,
      socketId: firstSock.id,
      username: firstInfo.username,
      avatarUrl: firstInfo.avatarUrl,
      elo: firstInfo.elo,
      isBot: false,
      connected: true,
      themeTokens: firstInfo.themeTokens,
      turnTimesMs: [],
      graceTimer: null,
    };

    const player1: MatchPlayer = {
      userId: secondInfo.userId,
      socketId: secondSock.id,
      username: secondInfo.username,
      avatarUrl: secondInfo.avatarUrl,
      elo: secondInfo.elo,
      isBot: false,
      connected: true,
      themeTokens: secondInfo.themeTokens,
      turnTimesMs: [],
      graceTimer: null,
    };

    const match: ActiveMatch = {
      id: matchId,
      gameSlug,
      mode,
      state: engine.getInitialState(),
      players: [player0, player1],
      moveHistory: [],
      turnStartedAt: Date.now(),
      turnDeadline: Date.now() + this.turnDurationMs,
      pausedTurnRemainingMs: null,
      turnTimer: null,
      botTimer: null,
      settled: false,
    };

    this.matches.set(matchId, match);
    this.userActiveMatch.set(player0.userId, matchId);
    this.userActiveMatch.set(player1.userId, matchId);

    void firstSock.join(this.roomChannel(matchId));
    void secondSock.join(this.roomChannel(matchId));

    this.startTurnTimer(match, this.turnDurationMs);

    firstSock.emit('match_found', this.buildSnapshot(match, 0));
    secondSock.emit('match_found', this.buildSnapshot(match, 1));
  }

  private startTurnTimer(match: ActiveMatch, durationMs: number): void {
    if (match.turnTimer) clearTimeout(match.turnTimer);

    const now = Date.now();
    match.turnStartedAt = now;
    match.turnDeadline = now + durationMs;

    match.turnTimer = setTimeout(() => {
      if (match.settled) return;
      const stateWithTurn = match.state as { currentTurn?: PlayerIndex };
      const timedOutPlayer: PlayerIndex = stateWithTurn.currentTurn ?? 0;
      void this.endMatchByForfeit(match, timedOutPlayer, 'turn_timeout');
    }, durationMs);
  }

  private scheduleBotTurn(match: ActiveMatch, botTurn: PlayerIndex): void {
    const engine = getGameEngine(match.gameSlug);
    if (!engine) return;
    if (match.botTimer) clearTimeout(match.botTimer);

    match.botTimer = setTimeout(() => {
      match.botTimer = null;
      if (match.settled || match.pausedTurnRemainingMs !== null) return;
      const botMove = engine.getBotMove(match.state, match.botDifficulty ?? 'medium');
      this.applyValidatedMove(match, botTurn, botMove);
    }, this.botMoveDelayMs);
  }

  private applyValidatedMove(match: ActiveMatch, playerIdx: PlayerIndex, move: unknown): void {
    const engine = getGameEngine(match.gameSlug);
    if (!engine) return;

    if (match.turnTimer) {
      clearTimeout(match.turnTimer);
      match.turnTimer = null;
    }

    const elapsedMs = Math.max(200, Date.now() - match.turnStartedAt);
    match.players[playerIdx].turnTimesMs.push(elapsedMs);

    match.state = engine.applyMove(match.state, move, playerIdx);
    match.moveHistory.push({
      moveNumber: match.moveHistory.length + 1,
      playerIndex: playerIdx,
      move,
      elapsedMs,
    });

    const outcome = engine.checkOutcome(match.state);
    if (outcome.status !== 'ongoing') {
      void this.settleAndFinishMatch(match, outcome, 'completed');
      return;
    }

    this.startTurnTimer(match, this.turnDurationMs);
    this.io.to(this.roomChannel(match.id)).emit('match_updated', {
      matchId: match.id,
      state: match.state,
      turnDeadline: match.turnDeadline,
      serverTime: Date.now(),
      moveHistory: match.moveHistory,
    });

    const nextTurn = (match.state as { currentTurn: PlayerIndex }).currentTurn;
    if (match.players[nextTurn].isBot) {
      this.scheduleBotTurn(match, nextTurn);
    }
  }

  private async endMatchByForfeit(
    match: ActiveMatch,
    forfeiterIdx: PlayerIndex,
    reason: 'forfeit' | 'turn_timeout' | 'disconnect_timeout'
  ): Promise<void> {
    if (match.settled) return;
    const winnerIdx: PlayerIndex = forfeiterIdx === 0 ? 1 : 0;
    const outcome: MatchOutcome = {
      status: 'win',
      winner: winnerIdx,
    };
    await this.settleAndFinishMatch(match, outcome, reason);
  }

  private async endMatchAsAbandoned(match: ActiveMatch): Promise<void> {
    if (match.settled) return;
    const outcome: MatchOutcome = {
      status: 'draw',
      winner: null,
    };
    await this.settleAndFinishMatch(match, outcome, 'abandoned');
  }

  private async settleAndFinishMatch(
    match: ActiveMatch,
    outcome: MatchOutcome,
    endReason: 'completed' | 'forfeit' | 'turn_timeout' | 'disconnect_timeout' | 'abandoned'
  ): Promise<void> {
    if (match.settled) return;
    match.settled = true;

    if (match.turnTimer) clearTimeout(match.turnTimer);
    if (match.botTimer) clearTimeout(match.botTimer);
    for (const p of match.players) {
      if (p.graceTimer) clearTimeout(p.graceTimer);
    }

    const engine = getGameEngine(match.gameSlug);
    const minMovesForWin = engine?.minMovesForWin ?? 5;
    const totalMoves = match.moveHistory.length;

    const rewards: Record<string, PersistedPlayerReward> = {};

    await Promise.all(
      ([0, 1] as PlayerIndex[]).map(async (idx) => {
        const player = match.players[idx];
        const opponent = match.players[idx === 0 ? 1 : 0];
        if (player.isBot) return;

        let result: 'win' | 'loss' | 'draw' | 'forfeit_win' | 'forfeit_loss' | 'abandoned' = 'draw';
        if (endReason === 'abandoned') {
          result = 'abandoned';
        } else if (outcome.status === 'draw') {
          result = 'draw';
        } else if (endReason === 'completed') {
          result = outcome.winner === idx ? 'win' : 'loss';
        } else {
          result = outcome.winner === idx ? 'forfeit_win' : 'forfeit_loss';
        }

        const avgTurnTimeMs =
          player.turnTimesMs.length > 0
            ? player.turnTimesMs.reduce((sum, t) => sum + t, 0) / player.turnTimesMs.length
            : 10000;

        try {
          rewards[player.userId] = await this.settleReward({
            userId: player.userId,
            matchId: match.id,
            gameSlug: match.gameSlug,
            mode: match.mode,
            botDifficulty: match.botDifficulty,
            opponentElo: opponent.elo,
            result,
            avgTurnTimeMs,
            movesPlayed: totalMoves,
            minMovesForWin,
          });
        } catch (err) {
          console.error(`Failed to settle reward for ${player.userId}:`, err);
        }
      })
    );

    this.io.to(this.roomChannel(match.id)).emit('match_ended', {
      matchId: match.id,
      state: match.state,
      outcome,
      endReason,
      moveHistory: match.moveHistory,
      rewards,
    });

    for (const p of match.players) {
      if (!p.isBot) {
        this.userActiveMatch.delete(p.userId);
        if (p.socketId) {
          const sock = this.io.sockets.sockets.get(p.socketId);
          void sock?.leave(this.roomChannel(match.id));
        }
      }
    }
    this.matches.delete(match.id);
  }

  private buildSnapshot(match: ActiveMatch, myPlayerIndex: PlayerIndex): MatchSnapshot {
    return {
      matchId: match.id,
      gameSlug: match.gameSlug,
      mode: match.mode,
      botDifficulty: match.botDifficulty,
      state: match.state,
      players: match.players.map((p) => ({
        userId: p.userId,
        username: p.username,
        avatarUrl: p.avatarUrl,
        elo: p.elo,
        isBot: p.isBot,
        connected: p.connected,
        themeTokens: p.themeTokens,
      })),
      myPlayerIndex,
      turnDeadline: match.turnDeadline,
      serverTime: Date.now(),
      isPaused: match.pausedTurnRemainingMs !== null,
      moveHistory: match.moveHistory,
    };
  }
}
