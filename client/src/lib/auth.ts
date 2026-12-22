import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { isSupabaseConfigured, supabase } from './supabase';

export type OAuthProvider = 'google' | 'facebook';

const NATIVE_REDIRECT_URL = 'com.gridarena.app://login-callback';

export async function signInWithOAuthProvider(provider: OAuthProvider): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) {
    return { error: 'Supabase environment variables are not configured.' };
  }

  const isNative = Capacitor.isNativePlatform();
  const redirectTo = isNative ? NATIVE_REDIRECT_URL : window.location.origin;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: isNative,
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (isNative && data?.url) {
    await Browser.open({ url: data.url });
  }

  return {};
}

export async function signInAsGuest(): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) {
    return { error: 'Supabase environment variables are not configured.' };
  }

  const { error } = await supabase.auth.signInAnonymously();
  if (error) {
    return { error: error.message };
  }
  return {};
}

export async function linkOAuthProvider(provider: OAuthProvider): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) {
    return { error: 'Supabase environment variables are not configured.' };
  }

  const isNative = Capacitor.isNativePlatform();
  const redirectTo = isNative ? NATIVE_REDIRECT_URL : window.location.origin;

  const { data, error } = await supabase.auth.linkIdentity({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: isNative,
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (isNative && data?.url) {
    await Browser.open({ url: data.url });
  }

  return {};
}

export function registerNativeOAuthListener(
  onSessionUpdated?: () => void,
  onAuthError?: (message: string) => void
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  const listenerPromise = App.addListener('appUrlOpen', async ({ url }) => {
    if (!url || !url.startsWith(NATIVE_REDIRECT_URL)) return;

    try {
      await Browser.close();
    } catch {
      // Browser may already be closed by the OS
    }

    try {
      const parsed = new URL(url);
      const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
      const errorDesc =
        parsed.searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        parsed.searchParams.get('error') ||
        hashParams.get('error');

      if (errorDesc) {
        onAuthError?.(errorDesc);
        return;
      }

      const code = parsed.searchParams.get('code');
      const accessToken = hashParams.get('access_token') || parsed.searchParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token') || parsed.searchParams.get('refresh_token');

      if (code) {
        await supabase.auth.exchangeCodeForSession(code);
        onSessionUpdated?.();
      } else if (accessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        onSessionUpdated?.();
      }
    } catch (err) {
      console.error('Native OAuth callback parsing failed:', err);
      onAuthError?.('Could not complete sign-in redirect.');
    }
  });

  return () => {
    void listenerPromise.then((handle) => handle.remove());
  };
}
