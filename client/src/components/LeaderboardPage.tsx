import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy, User as UserIcon } from 'lucide-react';
import { listPlayableGames } from '../engine/registry';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { GameRating, LeaderboardEntry, Profile } from '../types/platform';

interface LeaderboardPageProps {
  profile: Profile | null;
  ratings: Record<string, GameRating>;
}

export const LeaderboardPage: React.FC<LeaderboardPageProps> = ({ profile, ratings }) => {
  const games = listPlayableGames();
  const [selectedSlug, setSelectedSlug] = useState(games[0]?.gameSlug || 'tictactoe');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchLeaderboard = async (slug: string) => {
    if (!isSupabaseConfigured) {
      const r = ratings[slug];
      if (profile) {
        setEntries([
          {
            user_id: profile.id,
            game_slug: slug,
            elo_rating: r?.elo_rating ?? 1000,
            wins: r?.wins ?? 0,
            losses: r?.losses ?? 0,
            draws: r?.draws ?? 0,
            username: profile.username,
            avatar_url: profile.avatar_url,
            matches_played: profile.matches_played,
            matches_completed: profile.matches_completed,
          },
        ]);
      }
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('leaderboard_entries')
        .select('*')
        .eq('game_slug', slug)
        .order('elo_rating', { ascending: false })
        .limit(50);

      if (!error && data) {
        setEntries(data as LeaderboardEntry[]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLeaderboard(selectedSlug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSlug, profile, ratings]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <Trophy className="h-6 w-6 text-orange-500" />
            <span>Global Arena Leaderboard</span>
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {isSupabaseConfigured
              ? 'Ranked by authoritative Elo rating and match completion integrity'
              : 'Showing your local arcade stats (connect Supabase for global rankings)'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-stone-200 bg-stone-100 p-1">
            {games.map((g) => (
              <button
                key={g.gameSlug}
                type="button"
                onClick={() => setSelectedSlug(g.gameSlug)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-150 ${
                  selectedSlug === g.gameSlug
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g.gameSlug === 'tictactoe' ? 'Classic 3×3' : 'Ultimate 9×9'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void fetchLeaderboard(selectedSlug)}
            className="rounded-xl border border-stone-200 bg-white p-2 text-slate-600 shadow-sm transition hover:bg-stone-50"
            title="Refresh leaderboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-[#faf8f5] text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Rank</th>
                <th className="px-4 py-3.5">Player</th>
                <th className="px-4 py-3.5">Elo</th>
                <th className="px-4 py-3.5">W / L / D</th>
                <th className="px-4 py-3.5 text-right">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">
                    {loading
                      ? 'Loading rankings...'
                      : 'No ranked entries yet. Play a match to claim #1!'}
                  </td>
                </tr>
              ) : (
                entries.map((entry, idx) => {
                  const completionPct =
                    entry.matches_played > 0
                      ? Math.round((entry.matches_completed / entry.matches_played) * 100)
                      : 100;

                  return (
                    <tr key={entry.user_id} className="transition hover:bg-[#faf8f5]">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold">
                        {idx === 0 ? (
                          <span className="rounded-md bg-orange-100 px-2 py-0.5 text-orange-700">#1</span>
                        ) : idx === 1 ? (
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-slate-700">#2</span>
                        ) : idx === 2 ? (
                          <span className="rounded-md bg-teal-50 px-2 py-0.5 text-teal-700">#3</span>
                        ) : (
                          <span className="text-slate-500">#{idx + 1}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          {entry.avatar_url ? (
                            <img
                              src={entry.avatar_url}
                              alt={entry.username}
                              className="h-7 w-7 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-50 ring-1 ring-teal-200">
                              <UserIcon className="h-4 w-4 text-teal-600" />
                            </div>
                          )}
                          <span className="font-bold text-slate-900">{entry.username}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono font-bold text-teal-600">
                        {entry.elo_rating}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                        <span className="text-teal-600">{entry.wins}</span> /{' '}
                        <span className="text-orange-600">{entry.losses}</span> /{' '}
                        <span className="text-slate-500">{entry.draws}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-600">
                        {completionPct}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
