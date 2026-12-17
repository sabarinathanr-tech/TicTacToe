import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { linkOAuthProvider, OAuthProvider } from '../lib/auth';

export const GuestLinkBanner: React.FC = () => {
  const [linking, setLinking] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLink = async (provider: OAuthProvider) => {
    setError(null);
    setLinking(provider);
    const res = await linkOAuthProvider(provider);
    if (res.error) {
      setError(res.error);
      setLinking(null);
    }
  };

  return (
    <div className="border-b border-orange-200 bg-gradient-to-r from-orange-50 via-amber-50/70 to-teal-50/60 px-4 py-2.5">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <ShieldAlert className="h-4 w-4 shrink-0 text-orange-600" />
          <span className="text-slate-700">
            <strong className="font-bold text-orange-900">Guest Session Active:</strong>{' '}
            Link Google / Facebook to Save Progress — keep all your earned Gold, Elo, and unlocked themes.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={linking !== null}
            onClick={() => handleLink('google')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#dadce0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3c4043] shadow-sm transition-all duration-150 hover:bg-[#f8f9fa] active:scale-[0.98] disabled:opacity-60"
          >
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.05v3.14C3.06 21.17 7.21 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.05C.38 7.55 0 9.06 0 10.69s.38 3.14 1.05 4.48l3.98-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.06 2.83 1.05 6.82l3.98 3.14C6.01 6.94 8.76 4.75 12 4.75z"
              />
            </svg>
            <span>{linking === 'google' ? 'Linking...' : 'Link Google'}</span>
          </button>
          <button
            type="button"
            disabled={linking !== null}
            onClick={() => handleLink('facebook')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1877F2] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#166fe5] active:scale-[0.98] disabled:opacity-60"
          >
            <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
            <span>{linking === 'facebook' ? 'Linking...' : 'Link Facebook'}</span>
          </button>
        </div>
      </div>
      {error && <p className="mx-auto mt-1 max-w-6xl text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
};
