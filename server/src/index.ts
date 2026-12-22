import http from 'http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { env, isOriginAllowed } from './config/env';
import { BotDifficulty } from './engine/types';
import { shopRouter } from './routes/shop';
import { MatchManager } from './services/matchManager';
import { getSupabaseAdmin, loadPlayerSessionProfile, PlayerSessionProfile } from './services/supabase';

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '16kb' }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/shop', shopRouter);

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  },
  pingInterval: 10_000,
  pingTimeout: 10_000,
});

// Verify Supabase JWT on Socket.IO handshake and attach profile & Elo ratings
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      next(new Error('Authentication token required'));
      return;
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) {
      next(new Error('Invalid or expired session token'));
      return;
    }

    const sessionProfile = await loadPlayerSessionProfile(data.user.id);
    socket.data.user = sessionProfile;
    next();
  } catch (err) {
    console.error('Socket auth middleware error:', err);
    next(new Error('Authentication verification failed'));
  }
});

const matchManager = new MatchManager(io);
const inFlightLobbyActions = new Set<string>();

io.on('connection', (socket) => {
  const userProfile = socket.data.user as PlayerSessionProfile;

  // Per-socket sliding-window rate limiter (max 25 events per 2 seconds)
  let windowStart = Date.now();
  let eventCount = 0;
  socket.use((_packet, next) => {
    const now = Date.now();
    if (now - windowStart > 2000) {
      windowStart = now;
      eventCount = 0;
    }
    eventCount++;
    if (eventCount > 25) {
      next(new Error('Rate limit exceeded'));
      return;
    }
    next();
  });

  // Check if user is reconnecting within the 20s grace period (or notify no active match)
  matchManager.handleSocketConnect(socket, userProfile);

  socket.on('sync_active_match', () => {
    matchManager.handleSocketConnect(socket, socket.data.user as PlayerSessionProfile);
  });

  socket.on('refresh_profile', async (ack?: (res: { ok: boolean; profile?: PlayerSessionProfile }) => void) => {
    try {
      const updated = await loadPlayerSessionProfile(userProfile.userId);
      socket.data.user = updated;
      ack?.({ ok: true, profile: updated });
    } catch {
      ack?.({ ok: false });
    }
  });

  const withLobbyGuard = async <T>(
    ack: ((res: T) => void) | undefined,
    busyResponse: T,
    fn: (freshProfile: PlayerSessionProfile) => T
  ) => {
    if (inFlightLobbyActions.has(userProfile.userId)) {
      ack?.(busyResponse);
      return;
    }
    inFlightLobbyActions.add(userProfile.userId);
    try {
      const freshProfile = await loadPlayerSessionProfile(userProfile.userId).catch(() => userProfile);
      socket.data.user = freshProfile;
      if (!socket.connected) return;
      const result = fn(freshProfile);
      ack?.(result);
    } finally {
      inFlightLobbyActions.delete(userProfile.userId);
    }
  };

  socket.on(
    'join_ranked_queue',
    (
      payload: { gameSlug: string },
      ack?: (res: { ok: boolean; error?: string; elo?: number }) => void
    ) => {
      void withLobbyGuard(ack, { ok: false, error: 'Lobby request already in progress' }, (freshProfile) =>
        matchManager.joinRankedQueue(socket, freshProfile, payload?.gameSlug)
      );
    }
  );

  socket.on('leave_ranked_queue', () => {
    matchManager.leaveRankedQueue(userProfile.userId);
  });

  socket.on(
    'create_custom_room',
    (
      payload: { gameSlug: string },
      ack?: (res: { ok: boolean; roomCode?: string; error?: string }) => void
    ) => {
      void withLobbyGuard(ack, { ok: false, error: 'Lobby request already in progress' }, (freshProfile) =>
        matchManager.createCustomRoom(socket, freshProfile, payload?.gameSlug)
      );
    }
  );

  socket.on('cancel_custom_room', () => {
    matchManager.cancelCustomRoom(userProfile.userId);
  });

  socket.on(
    'join_custom_room',
    (
      payload: { roomCode: string },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      void withLobbyGuard(ack, { ok: false, error: 'Lobby request already in progress' }, (freshProfile) =>
        matchManager.joinCustomRoom(socket, freshProfile, payload?.roomCode || '')
      );
    }
  );

  socket.on(
    'start_bot_match',
    (
      payload: { gameSlug: string; difficulty: BotDifficulty },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      void withLobbyGuard(ack, { ok: false, error: 'Lobby request already in progress' }, (freshProfile) =>
        matchManager.startBotMatch(
          socket,
          freshProfile,
          payload?.gameSlug,
          payload?.difficulty || 'medium'
        )
      );
    }
  );

  socket.on(
    'make_move',
    async (
      payload: { matchId: string; move: unknown },
      ack?: (res: { ok: boolean; error?: string }) => void
    ) => {
      const result = await matchManager.handleMakeMove(socket, userProfile.userId, payload);
      ack?.(result);
    }
  );

  socket.on('forfeit_match', async (payload: { matchId: string }) => {
    if (payload?.matchId) {
      await matchManager.handleForfeit(userProfile.userId, payload.matchId);
    }
  });

  socket.on('disconnect', () => {
    matchManager.handleSocketDisconnect(socket, userProfile.userId);
  });
});

httpServer.listen(env.port, () => {
  console.log(`GridArena authoritative server listening on port ${env.port}`);
});

process.on('SIGTERM', () => {
  matchManager.dispose();
  httpServer.close(() => process.exit(0));
});
