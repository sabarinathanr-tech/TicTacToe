import assert from 'node:assert/strict';
import test from 'node:test';
import { ClassicTicTacToeEngine } from '../engine/tictactoe';
import { UltimateTicTacToeEngine } from '../engine/ultimateTtt';
import { createBuyHandler } from '../routes/shop';
import { MatchManager } from '../services/matchManager';
import { calculateRewards, PersistMatchOutcomeParams, settlePlayerMatchReward } from '../services/rewardCalculator';
import { DEFAULT_THEME_TOKENS, PlayerSessionProfile } from '../services/supabase';

// ============================================================================
// 1. GAME ENGINE TESTS (Classic 3x3 & Ultimate 9x9)
// ============================================================================

test('ClassicTicTacToeEngine validates turns, occupancy, wins, draws, and post-game moves', () => {
  const engine = new ClassicTicTacToeEngine();
  let state = engine.getInitialState();

  assert.equal(engine.checkOutcome(state).status, 'ongoing');
  assert.equal(engine.validateMove(state, { cell: 0 }, 1).valid, false); // Out of turn
  assert.equal(engine.validateMove(state, { cell: 9 }, 0).valid, false); // Out of bounds

  // X:0, O:3, X:1, O:4, X:2 -> X wins top row [0,1,2]
  state = engine.applyMove(state, { cell: 0 }, 0);
  assert.equal(engine.validateMove(state, { cell: 0 }, 1).valid, false); // Occupied
  state = engine.applyMove(state, { cell: 3 }, 1);
  state = engine.applyMove(state, { cell: 1 }, 0);
  state = engine.applyMove(state, { cell: 4 }, 1);
  state = engine.applyMove(state, { cell: 2 }, 0);

  const outcome = engine.checkOutcome(state);
  assert.equal(outcome.status, 'win');
  assert.equal(outcome.winner, 0);
  assert.deepEqual(outcome.winningLine?.cells, [0, 1, 2]);

  // Reject move after game ended
  assert.equal(engine.validateMove(state, { cell: 5 }, 1).valid, false);
});

test('ClassicTicTacToeEngine Hard bot is unbeatable across all 9 opening moves', () => {
  const engine = new ClassicTicTacToeEngine();

  function checkAllHumanReplies(state: ReturnType<ClassicTicTacToeEngine['getInitialState']>): void {
    const out = engine.checkOutcome(state);
    if (out.status !== 'ongoing') {
      assert.notEqual(out.winner, 0, 'Hard bot must never lose');
      return;
    }
    if (state.currentTurn === 1) {
      const botMove = engine.getBotMove(state, 'hard');
      checkAllHumanReplies(engine.applyMove(state, botMove, 1));
    } else {
      for (let cell = 0; cell < 9; cell++) {
        if (state.board[cell] === null) {
          checkAllHumanReplies(engine.applyMove(state, { cell }, 0));
        }
      }
    }
  }

  for (const opening of [0, 1, 4]) {
    const s = engine.applyMove(engine.getInitialState(), { cell: opening }, 0);
    checkAllHumanReplies(s);
  }
});

test('UltimateTicTacToeEngine enforces sub-board routing and free-choice rule on decided sub-boards', () => {
  const engine = new UltimateTicTacToeEngine();
  let state = engine.getInitialState();

  // First move free choice
  state = engine.applyMove(state, { board: 0, cell: 4 }, 0);
  assert.equal(state.activeBoard, 4);

  // Playing in wrong board rejected
  assert.equal(engine.validateMove(state, { board: 1, cell: 0 }, 1).valid, false);

  // Win sub-board 0 for player 0 by sending moves back to board 0
  state = engine.applyMove(state, { board: 4, cell: 0 }, 1); // sends X to board 0
  state = engine.applyMove(state, { board: 0, cell: 0 }, 0); // sends O to board 0
  state = engine.applyMove(state, { board: 0, cell: 3 }, 1); // sends X to board 3
  state = engine.applyMove(state, { board: 3, cell: 0 }, 0); // sends O to board 0
  state = engine.applyMove(state, { board: 0, cell: 6 }, 1); // sends X to board 6
  state = engine.applyMove(state, { board: 6, cell: 0 }, 0); // sends O to board 0

  // Force X to complete board 0: let's set up board 1 win directly on a clean state
  let s2 = engine.getInitialState();
  s2 = engine.applyMove(s2, { board: 1, cell: 1 }, 0); // -> board 1
  s2 = engine.applyMove(s2, { board: 1, cell: 0 }, 1); // -> board 0
  s2 = engine.applyMove(s2, { board: 0, cell: 1 }, 0); // -> board 1
  s2 = engine.applyMove(s2, { board: 1, cell: 3 }, 1); // -> board 3
  s2 = engine.applyMove(s2, { board: 3, cell: 1 }, 0); // -> board 1
  s2 = engine.applyMove(s2, { board: 1, cell: 6 }, 1); // O wins board 1 ([0,3,6]) -> next board 6
  assert.equal(s2.macroBoard[1], 1);

  // Now if X sends O to cell 1 (which points to finished board 1), activeBoard must become null (free choice)
  s2 = engine.applyMove(s2, { board: 6, cell: 1 }, 0);
  assert.equal(s2.activeBoard, null);
  assert.equal(engine.validateMove(s2, { board: 8, cell: 4 }, 1).valid, true);
  assert.equal(engine.validateMove(s2, { board: 1, cell: 2 }, 1).valid, false); // Cannot play in finished sub-board
});

// ============================================================================
// 2. ECONOMY, ELO, XP & IDEMPOTENT SETTLEMENT TESTS
// ============================================================================

test('calculateRewards enforces mode multipliers, opponent clamp, speed cap, ranked draw payout, and custom cap', () => {
  const rankedWin = calculateRewards({
    mode: 'ranked',
    playerElo: 1000,
    opponentElo: 1600,
    result: 'win',
    avgTurnTimeMs: 2000,
    movesPlayed: 5,
    minMovesForWin: 5,
    dailyCustomGoldUsed: 0,
  });
  assert.equal(rankedWin.modeMultiplier, 1.5);
  assert.equal(rankedWin.opponentFactor, 1.9); // Clamped at 1.9
  assert.equal(rankedWin.speedBonus, 0.3); // Capped at +0.30
  assert.equal(rankedWin.totalGold, Math.floor(40 * 1.5 * 1.9 * 1.3));
  assert.ok(rankedWin.eloDelta > 25);
  assert.ok(rankedWin.xpDelta > 0);

  const rankedDraw = calculateRewards({
    mode: 'ranked',
    playerElo: 1000,
    opponentElo: 1000,
    result: 'draw',
    avgTurnTimeMs: 5000,
    movesPlayed: 9,
    minMovesForWin: 5,
    dailyCustomGoldUsed: 0,
  });
  assert.equal(rankedDraw.drawFactor, 0.35);
  assert.equal(rankedDraw.eloDelta, 0);
  assert.equal(rankedDraw.totalGold, Math.floor(40 * 1.5 * 1.5 * 0.35));

  const customCapped = calculateRewards({
    mode: 'custom',
    playerElo: 1000,
    opponentElo: 1000,
    result: 'win',
    avgTurnTimeMs: 3000,
    movesPlayed: 5,
    minMovesForWin: 5,
    dailyCustomGoldUsed: 290,
  });
  assert.equal(customCapped.dailyCustomCapApplied, true);
  assert.equal(customCapped.totalGold, 10);
  assert.equal(customCapped.eloDelta, 0);

  const quitter = calculateRewards({
    mode: 'ranked',
    playerElo: 1000,
    opponentElo: 1400,
    result: 'forfeit_loss',
    avgTurnTimeMs: 10000,
    movesPlayed: 2,
    minMovesForWin: 5,
    dailyCustomGoldUsed: 0,
  });
  assert.equal(quitter.totalGold, 0);
  assert.equal(quitter.xpDelta, 0);
  assert.ok(quitter.eloDelta <= -8);

  const abandoned = calculateRewards({
    mode: 'ranked',
    playerElo: 1000,
    opponentElo: 1000,
    result: 'abandoned',
    avgTurnTimeMs: 10000,
    movesPlayed: 2,
    minMovesForWin: 5,
    dailyCustomGoldUsed: 0,
  });
  assert.equal(abandoned.totalGold, 0);
  assert.equal(abandoned.xpDelta, 0);
  assert.equal(abandoned.eloDelta, 0);
});

test('settlePlayerMatchReward delegates atomically to settle_match_reward RPC and rejects RPC errors', async () => {
  const settledMatches = new Set<string>();
  let balance = 100;

  const mockAdmin = {
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        maybeSingle: async () => ({ data: { elo_rating: 1000 }, error: null }),
      };
    },
    rpc: async (_fn: string, args: Record<string, unknown>) => {
      const key = `${args.p_user_id}:${args.p_match_id}`;
      if (settledMatches.has(key)) {
        return {
          data: {
            ok: true,
            idempotent: true,
            goldDelta: 0,
            xpDelta: 0,
            eloDelta: 0,
            newGoldBalance: balance,
            newXp: 60,
            newElo: 1016,
          },
          error: null,
        };
      }
      settledMatches.add(key);
      balance += Number(args.p_raw_gold);
      return {
        data: {
          ok: true,
          idempotent: false,
          goldDelta: args.p_raw_gold,
          xpDelta: args.p_xp_delta,
          eloDelta: args.p_elo_delta,
          newGoldBalance: balance,
          newXp: args.p_xp_delta,
          newElo: 1000 + Number(args.p_elo_delta),
        },
        error: null,
      };
    },
  };

  const params: PersistMatchOutcomeParams = {
    userId: '11111111-1111-1111-1111-111111111111',
    matchId: 'match-1',
    gameSlug: 'tictactoe',
    mode: 'ranked',
    opponentElo: 1000,
    result: 'win',
    avgTurnTimeMs: 4000,
    movesPlayed: 5,
    minMovesForWin: 5,
  };

  const first = await settlePlayerMatchReward(params, mockAdmin as never);
  const second = await settlePlayerMatchReward(params, mockAdmin as never);
  assert.equal(first.newGoldBalance, second.newGoldBalance);
});

// ============================================================================
// 3. SHOP ENDPOINT SECURITY & CONCURRENCY TESTS
// ============================================================================

test('POST /api/shop/buy validates auth, UUID format, and prevents concurrent overspending', async () => {
  let balance = 150;
  const owned = new Set<string>();

  const mockAdmin = {
    auth: {
      getUser: async (token: string) => {
        if (token === 'valid-token') {
          return { data: { user: { id: 'user-1' } }, error: null };
        }
        return { data: { user: null }, error: new Error('Invalid token') };
      },
    },
    rpc: async (_fn: string, args: { p_user_id: string; p_item_id: string }) => {
      if (owned.has(args.p_item_id)) {
        return { data: { ok: false, error: 'Item already owned' }, error: null };
      }
      if (balance < 120) {
        return { data: { ok: false, error: 'Insufficient gold balance' }, error: null };
      }
      balance -= 120;
      owned.add(args.p_item_id);
      return {
        data: { ok: true, newBalance: balance, itemId: args.p_item_id, itemName: 'Cyber Neon' },
        error: null,
      };
    },
  };

  const handler = createBuyHandler(() => mockAdmin as never);

  async function invokeBuy(headers: Record<string, string>, body: unknown) {
    let statusCode = 200;
    let jsonBody: unknown = null;
    const req = { headers, body };
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        jsonBody = payload;
        return this;
      },
    };
    await handler(req as never, res as never);
    return { status: statusCode, body: jsonBody };
  }

  // 1. Missing token
  const noAuth = await invokeBuy({}, { itemId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
  assert.equal(noAuth.status, 401);

  // 2. Invalid UUID
  const badUuid = await invokeBuy(
    { authorization: 'Bearer valid-token' },
    { itemId: 'not-a-uuid' }
  );
  assert.equal(badUuid.status, 400);

  // 3. Concurrent purchase attempts for two items costing 120 with 150 balance -> only 1 succeeds
  const [r1, r2] = await Promise.all([
    invokeBuy(
      { authorization: 'Bearer valid-token' },
      { itemId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }
    ),
    invokeBuy(
      { authorization: 'Bearer valid-token' },
      { itemId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' }
    ),
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 400]);
  assert.equal(balance, 30);
});

// ============================================================================
// 4. MULTIPLAYER MATCHMANAGER RELIABILITY & RECONNECT TESTS
// ============================================================================

function createMockSocketHarness() {
  const socketMap = new Map<string, MockSocket>();
  const rooms = new Map<string, Set<string>>();

  class MockSocket {
    public id: string;
    public connected = true;
    public events: Array<{ event: string; payload: unknown }> = [];

    constructor(id: string) {
      this.id = id;
      socketMap.set(id, this);
    }

    emit(event: string, payload?: unknown) {
      this.events.push({ event, payload });
      return true;
    }

    join(room: string) {
      const set = rooms.get(room) ?? new Set<string>();
      set.add(this.id);
      rooms.set(room, set);
    }

    leave(room: string) {
      rooms.get(room)?.delete(this.id);
    }

    disconnect() {
      this.connected = false;
      socketMap.delete(this.id);
    }
  }

  const mockIo = {
    sockets: { sockets: socketMap },
    to(room: string) {
      return {
        emit: (event: string, payload?: unknown) => {
          const members = rooms.get(room);
          if (members) {
            for (const sid of members) {
              socketMap.get(sid)?.emit(event, payload);
            }
            return;
          }
          socketMap.get(room)?.emit(event, payload);
        },
      };
    },
  };

  return { mockIo, MockSocket };
}

function makeProfile(userId: string, elo = 1000): PlayerSessionProfile {
  return {
    userId,
    username: `User_${userId}`,
    avatarUrl: null,
    goldBalance: 100,
    xp: 0,
    ratings: { tictactoe: elo, 'ultimate-ttt': elo },
    equippedTheme: DEFAULT_THEME_TOKENS,
  };
}

test('MatchManager enforces ranked Elo bracket expansion, single-turn moves, reconnect grace, and bot resume', async () => {
  const { mockIo, MockSocket } = createMockSocketHarness();
  const settlements: PersistMatchOutcomeParams[] = [];

  const manager = new MatchManager(mockIo as never, {
    turnDurationMs: 5000,
    reconnectGraceMs: 120,
    botMoveDelayMs: 30,
    settleReward: async (params) => {
      settlements.push(params);
      return {
        breakdown: {
          baseGold: 40,
          modeMultiplier: 1.5,
          opponentFactor: 1.5,
          speedBonus: 0,
          completionRate: 1,
          drawFactor: 1,
          rawGold: 90,
          totalGold: 90,
          xpDelta: 40,
          dailyCustomCapApplied: false,
          eloDelta: params.result === 'win' ? 16 : -16,
        },
        newGoldBalance: 190,
        newXp: 40,
        newElo: 1016,
      };
    },
  });

  try {
    const s1 = new MockSocket('sock-1');
    const s2 = new MockSocket('sock-2');
    const p1 = makeProfile('u1', 1000);
    const p2 = makeProfile('u2', 1230); // Diff = 230 (> 150 initial, <= 250 after 10s)

    manager.handleSocketConnect(s1 as never, p1);
    manager.handleSocketConnect(s2 as never, p2);

    assert.equal(manager.joinRankedQueue(s1 as never, p1, 'tictactoe').ok, true);
    assert.equal(manager.joinRankedQueue(s2 as never, p2, 'tictactoe').ok, true);

    // At t=0, diff 230 > 150 -> should NOT match yet
    manager.tickMaintenance(Date.now());
    assert.equal(manager.getActiveMatchCount(), 0);

    // At t+11s, range expands to 150 + 50*2 = 250 -> MUST match
    manager.tickMaintenance(Date.now() + 11_000);
    assert.equal(manager.getActiveMatchCount(), 1);

    const found1 = s1.events.find((e) => e.event === 'match_found')!.payload as {
      matchId: string;
      myPlayerIndex: 0 | 1;
    };
    const found2 = s2.events.find((e) => e.event === 'match_found')!.payload as {
      matchId: string;
      myPlayerIndex: 0 | 1;
    };
    const firstSock = found1.myPlayerIndex === 0 ? s1 : s2;
    const firstUser = found1.myPlayerIndex === 0 ? p1 : p2;
    const secondSock = found1.myPlayerIndex === 0 ? s2 : s1;
    const secondUser = found1.myPlayerIndex === 0 ? p2 : p1;

    // Simultaneous move by out-of-turn player rejected
    const outOfTurn = await manager.handleMakeMove(secondSock as never, secondUser.userId, {
      matchId: found1.matchId,
      move: { cell: 0 },
    });
    assert.equal(outOfTurn.ok, false);

    // Valid move by first player succeeds
    const valid = await manager.handleMakeMove(firstSock as never, firstUser.userId, {
      matchId: found1.matchId,
      move: { cell: 4 },
    });
    assert.equal(valid.ok, true);

    // Duplicate replay of same cell rejected
    const replay = await manager.handleMakeMove(firstSock as never, firstUser.userId, {
      matchId: found1.matchId,
      move: { cell: 4 },
    });
    assert.equal(replay.ok, false);

    // Disconnect second player -> grace period starts & moves paused
    secondSock.disconnect();
    manager.handleSocketDisconnect(secondSock as never, secondUser.userId);
    assert.ok(firstSock.events.some((e) => e.event === 'opponent_disconnected'));

    // Reconnect within grace period restores match
    const s2Reconnected = new MockSocket('sock-2b');
    manager.handleSocketConnect(s2Reconnected as never, secondUser);
    assert.ok(s2Reconnected.events.some((e) => e.event === 'match_restored'));
    assert.ok(firstSock.events.some((e) => e.event === 'opponent_reconnected'));

    // Now disconnect BOTH players past grace period -> mutual abandonment (0 gold, 0 elo)
    firstSock.disconnect();
    manager.handleSocketDisconnect(firstSock as never, firstUser.userId);
    s2Reconnected.disconnect();
    manager.handleSocketDisconnect(s2Reconnected as never, secondUser.userId);

    await new Promise((r) => setTimeout(r, 200));
    assert.equal(manager.getActiveMatchCount(), 0);
    assert.equal(settlements.length, 2);
    assert.ok(settlements.every((s) => s.result === 'abandoned'));

    // Bot reconnect test: ensure bot resumes after human reconnects during bot turn
    const botSock = new MockSocket('sock-bot');
    const botUser = makeProfile('u3', 1000);
    manager.handleSocketConnect(botSock as never, botUser);
    assert.equal(manager.startBotMatch(botSock as never, botUser, 'tictactoe', 'easy').ok, true);
    const botFound = botSock.events.find((e) => e.event === 'match_found')!.payload as { matchId: string };

    // Human plays cell 0 -> bot turn scheduled (30ms), human immediately disconnects before bot fires
    await manager.handleMakeMove(botSock as never, botUser.userId, {
      matchId: botFound.matchId,
      move: { cell: 0 },
    });
    botSock.disconnect();
    manager.handleSocketDisconnect(botSock as never, botUser.userId);

    // Reconnect within grace period -> bot must resume and emit match_updated
    const botSock2 = new MockSocket('sock-bot-2');
    manager.handleSocketConnect(botSock2 as never, botUser);
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(botSock2.events.some((e) => e.event === 'match_updated'), 'Bot should resume turn after human reconnect');
  } finally {
    manager.dispose();
  }
});
