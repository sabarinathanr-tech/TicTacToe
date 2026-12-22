import React, { useState } from 'react';
import { UserCheck, X } from 'lucide-react';
import { OAuthProvider, signInAsGuest, signInWithOAuthProvider } from '../lib/auth';
import { BrandLogo } from './BrandLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setBusy(provider);
    const res = await signInWithOAuthProvider(provider);
    if (res.error) {
      setError(res.error);
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setBusy('guest');
    const res = await signInAsGuest();
    setBusy(null);
    if (res.error) {
      setError(res.error);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="animate-result-in relative w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 transition hover:bg-stone-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 flex items-center gap-3">
          <BrandLogo className="h-10 w-10 rounded-xl ring-1 ring-slate-900/10" />
          <h2 className="text-xl font-extrabold text-slate-900">Sign in to GridArena</h2>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleOAuth('google')}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#dadce0] bg-white px-4 py-3 text-sm font-semibold text-[#3c4043] shadow-sm transition-all duration-150 hover:bg-[#f8f9fa] active:scale-[0.99] disabled:opacity-60"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            <span>{busy === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => handleOAuth('facebook')}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#1877F2] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#166fe5] active:scale-[0.99] disabled:opacity-60"
          >
            <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
            <span>{busy === 'facebook' ? 'Connecting to Facebook...' : 'Continue with Facebook'}</span>
          </button>

          <div className="relative py-2">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-2 text-slate-400">or</span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGuest}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-bold text-teal-800 transition-all duration-150 hover:bg-teal-100 active:scale-[0.99] disabled:opacity-60"
          >
            <UserCheck className="h-4 w-4 text-teal-600" />
            <span>{busy === 'guest' ? 'Creating Guest Pass...' : 'Play as Guest'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
