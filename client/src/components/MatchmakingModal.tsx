import React, { useEffect, useState } from 'react';
import { Bot, Check, Copy, Cpu, Loader2, Shield, Swords, UserCheck, Users, WifiOff, X } from 'lucide-react';
import { Socket } from 'socket.io-client';
import { getGameEngine } from '../engine/registry';
import { BotDifficulty } from '../engine/types';
import { ConnectionState } from '../types/platform';

export type ModeTab = 'ranked' | 'custom' | 'bot';

interface MatchmakingModalProps {
  open: boolean;
  gameSlug: string;
  initialTab?: ModeTab;
  currentElo: number;
  connectionState: ConnectionState;
  isAuthenticated: boolean;
  socket: Socket | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onStartOfflineBot: (gameSlug: string, difficulty: BotDifficulty) => void;
}

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  open,
  gameSlug,
  initialTab,
  currentElo,
  connectionState,
  isAuthenticated,
  socket,
  onClose,
  onRequireAuth,
  onStartOfflineBot,
}) => {
  const canUseOnline = connectionState === 'online' && Boolean(socket?.connected) && isAuthenticated;
  const [tab, setTab] = useState<ModeTab>(initialTab || (canUseOnline ? 'ranked' : 'bot'));
  const [searchingRanked, setSearchingRanked] = useState(false);
  const [searchSeconds, setSearchSeconds] = useState(0);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [error, setError] = useState<string | null>(null);

  const engine = getGameEngine(gameSlug);

  useEffect(() => {
    if (open) {
      setTab(initialTab || (canUseOnline ? 'ranked' : 'bot'));
    } else {
      if (searchingRanked && socket) {
        socket.emit('leave_ranked_queue');
      }
      if (roomCode && socket) {
        socket.emit('cancel_custom_room');
      }
      setSearchingRanked(false);
      setSearchSeconds(0);
      setRoomCode(null);
      setJoinCode('');
      setError(null);
    }
  }, [open, initialTab, canUseOnline, searchingRanked, roomCode, socket]);

  useEffect(() => {
    if (!searchingRanked) {
      setSearchSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setSearchSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [searchingRanked]);

  if (!open || !engine) return null;

  const eloBracket = 150 + 50 * Math.floor(searchSeconds / 5);

  const handleJoinRanked = () => {
    setError(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!socket || !socket.connected) {
      setError('Arena server is waking up or offline.');
      return;
    }

    socket.emit(
      'join_ranked_queue',
      { gameSlug },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok) {
          setError(res?.error || 'Could not join ranked queue.');
        } else {
          setSearchingRanked(true);
        }
      }
    );
  };

  const handleLeaveRanked = () => {
    socket?.emit('leave_ranked_queue');
    setSearchingRanked(false);
  };

  const handleCreateRoom = () => {
    setError(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!socket || !socket.connected) {
      setError('Arena server is unavailable right now.');
      return;
    }

    socket.emit(
      'create_custom_room',
      { gameSlug },
      (res: { ok: boolean; roomCode?: string; error?: string }) => {
        if (!res?.ok || !res.roomCode) {
          setError(res?.error || 'Failed to create room.');
        } else {
          setRoomCode(res.roomCode);
        }
      }
    );
  };

  const handleCancelRoom = () => {
    socket?.emit('cancel_custom_room');
    setRoomCode(null);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!socket || !socket.connected) {
      setError('Arena server is unavailable right now.');
      return;
    }
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length !== 6) {
      setError('Enter a 6-character room code.');
      return;
    }

    socket.emit('join_custom_room', { roomCode: cleaned }, (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) {
        setError(res?.error || 'Room not found.');
      }
    });
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleStartBot = (forceOffline: boolean) => {
    setError(null);
    if (!forceOffline && canUseOnline && socket) {
      socket.emit(
        'start_bot_match',
        { gameSlug, difficulty: botDifficulty },
        (res: { ok: boolean; error?: string }) => {
          if (!res?.ok) {
            setError(res?.error || 'Could not start server bot match.');
          }
        }
      );
      return;
    }
    onStartOfflineBot(gameSlug, botDifficulty);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="animate-result-in relative w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Clean Header */}
        <div className="mb-5 flex items-center gap-3 pr-8">
          <h2 className="text-lg font-extrabold text-slate-900">{engine.displayName}</h2>
          <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700 ring-1 ring-teal-200">
            <Shield className="h-3.5 w-3.5" />
            {currentElo}
          </span>
        </div>

        {/* Mode Tabs */}
        <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1">
          <button
            type="button"
            disabled={searchingRanked || Boolean(roomCode)}
            onClick={() => {
              setError(null);
              setTab('ranked');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all duration-150 ${
              tab === 'ranked'
                ? 'bg-white text-teal-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Swords className="h-3.5 w-3.5" />
            <span>Ranked</span>
          </button>
          <button
            type="button"
            disabled={searchingRanked || Boolean(roomCode)}
            onClick={() => {
              setError(null);
              setTab('custom');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all duration-150 ${
              tab === 'custom'
                ? 'bg-white text-teal-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Custom</span>
          </button>
          <button
            type="button"
            disabled={searchingRanked || Boolean(roomCode)}
            onClick={() => {
              setError(null);
              setTab('bot');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all duration-150 ${
              tab === 'bot'
                ? 'bg-white text-teal-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Bot</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Ranked Tab */}
        {tab === 'ranked' && (
          <div className="animate-toast-pop space-y-4">
            {searchingRanked ? (
              <div className="flex flex-col items-center rounded-2xl border border-teal-200 bg-teal-50/70 p-6 text-center">
                <div className="relative mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-100">
                  <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
                </div>
                <p className="text-sm font-extrabold text-slate-900">Finding Opponent...</p>
                <p className="mt-1 font-mono text-xs font-semibold text-teal-700">
                  Elo {currentElo - eloBracket} – {currentElo + eloBracket} · {searchSeconds}s
                </p>
                <button
                  type="button"
                  onClick={handleLeaveRanked}
                  className="mt-4 rounded-xl border border-stone-300 bg-white px-5 py-2 text-xs font-bold text-slate-700 transition hover:bg-stone-50 active:scale-[0.98]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-[#faf8f5] p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                      <Swords className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">1v1 Ranked Duel</div>
                      <div className="text-xs font-medium text-slate-500">Live Elo Matchmaking</div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-orange-100 px-2.5 py-1 text-xs font-extrabold text-orange-700">
                    1.5× Gold
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleJoinRanked}
                  className="w-full rounded-xl bg-teal-600 py-3 text-sm font-extrabold tracking-wide text-white shadow-sm transition-all duration-150 hover:bg-teal-700 active:scale-[0.99]"
                >
                  {isAuthenticated ? 'START MATCH' : 'SIGN IN TO PLAY'}
                </button>
              </>
            )}
          </div>
        )}

        {/* Custom Room Tab (Free Fire-inspired clean 2-slot lobby + Create/Join) */}
        {tab === 'custom' && (
          <div className="animate-toast-pop space-y-4">
            {roomCode ? (
              <div className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    Room ID
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xl font-black tracking-[0.2em] text-slate-900">
                      {roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="rounded-lg border border-teal-200 bg-white p-1.5 text-teal-700 transition hover:bg-teal-100"
                      title="Copy code"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* 2-Slot Room Preview */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-2 rounded-xl border border-teal-300 bg-white p-3">
                    <UserCheck className="h-4 w-4 text-teal-600" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-teal-600">Slot 1 · Host</div>
                      <div className="truncate text-xs font-bold text-slate-900">Ready</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-white/60 p-3">
                    <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-slate-400">Slot 2</div>
                      <div className="truncate text-xs font-semibold text-slate-500">Waiting...</div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCancelRoom}
                  className="w-full rounded-xl border border-stone-300 bg-white py-2 text-xs font-bold text-slate-700 transition hover:bg-stone-50"
                >
                  Disband Room
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleCreateRoom}
                  className="flex w-full items-center justify-between rounded-2xl border border-teal-500/20 bg-teal-600 px-4 py-3.5 text-left text-white shadow-sm transition-all duration-150 hover:bg-teal-700 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3">
                    <Users className="h-5 w-5" />
                    <div>
                      <div className="text-sm font-extrabold">CREATE ROOM</div>
                      <div className="text-[11px] font-medium text-teal-100">Generate 6-char invite</div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                    1v1
                  </span>
                </button>

                <form
                  onSubmit={handleJoinRoom}
                  className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#faf8f5] p-2"
                >
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ROOM ID"
                    className="flex-1 bg-transparent px-2.5 py-2 font-mono text-sm font-black uppercase tracking-[0.2em] text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:font-bold placeholder:tracking-wider placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-all duration-150 hover:bg-orange-600 active:scale-[0.98]"
                  >
                    JOIN
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Bot Match Tab */}
        {tab === 'bot' && (
          <div className="animate-toast-pop space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'easy', label: 'Easy', mult: '0.3× Gold' },
                  { id: 'medium', label: 'Medium', mult: '0.6× Gold' },
                  { id: 'hard', label: 'Hard', mult: '1.0× Gold' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setBotDifficulty(d.id)}
                  className={`rounded-xl border p-3 text-center transition-all duration-150 ${
                    botDifficulty === d.id
                      ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-500/30'
                      : 'border-stone-200 bg-[#faf8f5] hover:border-stone-300 hover:bg-white'
                  }`}
                >
                  <div className="text-sm font-extrabold text-slate-900">{d.label}</div>
                  <div className="mt-0.5 text-[11px] font-bold text-orange-600">{d.mult}</div>
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {canUseOnline && (
                <button
                  type="button"
                  onClick={() => handleStartBot(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-extrabold text-white shadow-sm transition-all duration-150 hover:bg-teal-700 active:scale-[0.99]"
                >
                  <Cpu className="h-4 w-4" />
                  <span>START ONLINE BOT</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleStartBot(true)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold transition-all duration-150 active:scale-[0.99] ${
                  canUseOnline
                    ? 'border border-stone-200 bg-stone-100 text-slate-700 hover:bg-stone-200'
                    : 'bg-teal-600 text-white shadow-sm hover:bg-teal-700'
                }`}
              >
                <WifiOff className="h-4 w-4" />
                <span>{canUseOnline ? 'Practice Offline' : 'START BOT MATCH'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
