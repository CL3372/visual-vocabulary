import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const IS_NATIVE = Capacitor.isNativePlatform();

// Apple (Guideline 4.8) wants a private login such as Sign in with Apple next to any Google
// login, so the iPhone app offers email only until that is added.
export const SHOW_GOOGLE_SIGN_IN = Capacitor.getPlatform() !== 'ios';

/** Where Google sign-in returns to in the apps (see Info.plist / AndroidManifest). */
export const NATIVE_AUTH_REDIRECT = 'io.lexpix.app://auth';
/** Links in emails always open the website, whichever version sent them. */
export const WEB_URL = 'https://lexpix.io';

export interface AuthLink { type: 'recovery' | 'error'; error?: string }

// Read before createClient, which clears the address once it has used it.
function readAuthLink(): AuthLink | null {
  const p = new URLSearchParams(window.location.hash.slice(1));
  if (p.get('error')) {
    window.history.replaceState({}, '', window.location.pathname);
    return {
      type: 'error',
      error: p.get('error_code') === 'otp_expired'
        ? 'That email link has expired or was already used. If you just confirmed your email, sign in below. Otherwise, ask for a new link.'
        : 'Sign-in did not finish. Please try again.',
    };
  }
  return p.get('type') === 'recovery' && p.get('access_token') ? { type: 'recovery' } : null;
}
export const authLink = readAuthLink();

export const supabase = createClient(url, key, {
  // PKCE keeps the app's return link safe: the code in it is useless to any
  // other app, because only this one holds the matching secret.
  auth: { flowType: IS_NATIVE ? 'pkce' : 'implicit' },
});

// Emails requested in the app are opened on the website, so they must not
// depend on a secret stored inside the app.
export const supabaseEmail = IS_NATIVE
  ? createClient(url, key, {
      auth: {
        flowType: 'implicit', persistSession: false, autoRefreshToken: false,
        detectSessionInUrl: false, storageKey: 'vv-email-auth',
      },
    })
  : supabase;
