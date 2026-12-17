import React from 'react';
import {
  Coins,
  Download,
  Gamepad2,
  LogIn,
  LogOut,
  Palette,
  Trophy,
  User as UserIcon,
  Wifi,
  WifiOff,
  Loader2,
} from 'lucide-react';
import { ConnectionState, getLevelFromXp, Profile } from '../types/platform';
import { BrandLogo } from './BrandLogo';

export type ActiveTab = 'hub' | 'leaderboard' | 'shop';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  connectionState: ConnectionState;
  profile: Profile | null;
  isGuest: boolean;
  isAuthenticated: boolean;
  onOpenAuth: () => void;
  onSignOut: () => void;
  inMatch: boolean;
}

const APK_DOWNLOAD_URL =
  (import.meta.env.VITE_APK_DOWNLOAD_URL as string | undefined)?.trim() ||
  'https://github.com/your-org/your-repo/releases/latest/download/gridarena.apk';

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  connectionState,
  profile,
  isGuest,
  isAuthenticated,
  onOpenAuth,
  onSignOut,
  inMatch,
}) => {
  const statusConfig = {
    online: {
      label: 'Online',
      dot: 'bg-teal-500',
      pill: 'bg-teal-50 text-teal-700 border-teal-200',
      Icon: Wifi,
    },
    waking: {
      label: 'Waking Server...',
      dot: 'bg-orange-500 animate-pulse',
      pill: 'bg-orange-50 text-orange-700 border-orange-200',
      Icon: Loader2,
    },
    offline: {
      label: 'Offline Bot',
      dot: 'bg-slate-400',
      pill: 'bg-stone-100 text-slate-600 border-stone-200',
      Icon: WifiOff,
    },
  }[connectionState];

  const StatusIcon = statusConfig.Icon;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-[#faf8f5]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
        {/* Left: Brand + Status Pill */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('hub')}
            className="flex items-center gap-2 text-left transition-opacity duration-150 hover:opacity-85 active:scale-[0.98]"
          >
            <BrandLogo className="h-8 w-8 rounded-lg ring-1 ring-slate-900/10" />
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              GridArena
            </span>
          </button>

          <div
            className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex ${statusConfig.pill}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
            <StatusIcon className={`h-3 w-3 ${connectionState === 'waking' ? 'animate-spin' : ''}`} />
            <span>{statusConfig.label}</span>
          </div>
        </div>

        {/* Center: Primary Navigation Tabs (Desktop) */}
        {!inMatch && (
          <nav className="hidden items-center gap-1 rounded-xl border border-stone-200 bg-stone-100/80 p-1 md:flex">
            <button
              type="button"
              onClick={() => onSelectTab('hub')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                activeTab === 'hub'
                  ? 'bg-white text-teal-700 shadow-xs ring-1 ring-teal-500/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Arena</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('leaderboard')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                activeTab === 'leaderboard'
                  ? 'bg-white text-teal-700 shadow-xs ring-1 ring-teal-500/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('shop')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                activeTab === 'shop'
                  ? 'bg-white text-teal-700 shadow-xs ring-1 ring-teal-500/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Theme Shop</span>
            </button>
          </nav>
        )}

        {/* Right: APK + Level + Gold + Auth */}
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={APK_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-700 transition-all duration-150 hover:bg-teal-100 active:scale-[0.98]"
            title="Download Android App (.apk)"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Android App (.apk)</span>
            <span className="xl:hidden">APK</span>
          </a>

          {profile && (() => {
            const lvl = getLevelFromXp(profile.xp);
            const pct = Math.min(100, Math.round((lvl.currentLevelXp / lvl.nextLevelXp) * 100));
            return (
              <div className="flex items-center gap-1.5">
                <div
                  className="hidden min-w-[70px] flex-col rounded-xl border border-teal-200 bg-white px-2.5 py-1 sm:flex"
                  title={`${lvl.currentLevelXp}/${lvl.nextLevelXp} XP to Lv.${lvl.level + 1}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold leading-none text-teal-700">
                    <span>Lv.{lvl.level}</span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {lvl.currentLevelXp}/{lvl.nextLevelXp}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-teal-100">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-teal-500 transition-all duration-300"
                    />
                  </div>
                </div>
                <div
                  className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-800"
                  title="Gold Balance"
                >
                  <Coins className="h-3.5 w-3.5 text-orange-500" />
                  <span>{profile.gold_balance}</span>
                </div>
              </div>
            );
          })()}

          {isAuthenticated && profile ? (
            <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.username}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="h-4 w-4 text-slate-500" />
              )}
              <span className="hidden max-w-[100px] truncate text-xs font-semibold text-slate-700 sm:inline">
                {profile.username}
                {isGuest ? ' (Guest)' : ''}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className="text-slate-400 transition hover:text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-all duration-150 hover:bg-teal-700 active:scale-[0.98]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Tabs */}
      {!inMatch && (
        <div className="flex items-center justify-center border-t border-stone-200/70 px-4 py-1.5 md:hidden">
          <nav className="flex w-full max-w-md items-center gap-1 rounded-xl border border-stone-200 bg-stone-100/80 p-1">
            <button
              type="button"
              onClick={() => onSelectTab('hub')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                activeTab === 'hub' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Arena</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('leaderboard')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                activeTab === 'leaderboard' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Leaderboard</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('shop')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                activeTab === 'shop' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Theme Shop</span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
