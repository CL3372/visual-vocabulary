import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase, IS_NATIVE, NATIVE_AUTH_REDIRECT } from './supabase';

const handled = new Set<string>();

/** Finish Google sign-in when the phone opens io.lexpix.app://auth?code=… */
async function finishSignIn(url: string) {
  if (!url.startsWith(NATIVE_AUTH_REDIRECT) || handled.has(url)) return;
  handled.add(url);
  // Not available on Android, where the browser tab gives way by itself.
  Browser.close().catch(() => {});
  const params = new URL(url).searchParams;
  const code = params.get('code');
  const error = code
    ? (await supabase.auth.exchangeCodeForSession(code)).error?.message
    : params.get('error_description') ?? 'No sign-in code received';
  if (error) {
    console.error('[auth] Google sign-in failed', error);
    window.dispatchEvent(new CustomEvent('vv-auth-error', {
      detail: 'Google sign-in did not finish. Please try again.',
    }));
  }
}

export function initNativeAuth() {
  if (!IS_NATIVE) return;
  App.addListener('appUrlOpen', ({ url }) => { void finishSignIn(url); });
  // The phone may have closed the app while the browser was open.
  App.getLaunchUrl().then(r => { if (r?.url) void finishSignIn(r.url); }).catch(() => {});
}

export async function nativeGoogleSignIn() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: NATIVE_AUTH_REDIRECT, skipBrowserRedirect: true },
  });
  if (error) return error;
  await Browser.open({ url: data.url });
  return null;
}
