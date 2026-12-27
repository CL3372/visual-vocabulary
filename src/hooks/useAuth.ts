import { useEffect, useState, useCallback } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, supabaseEmail, IS_NATIVE, WEB_URL } from '../lib/supabase';
import { nativeGoogleSignIn } from '../lib/nativeAuth';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { error } = await supabaseEmail.auth.signUp({
      email, password, options: { emailRedirectTo: WEB_URL },
    });
    return error;
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabaseEmail.auth.resetPasswordForEmail(email, { redirectTo: WEB_URL });
    return error;
  }, []);

  const setNewPassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return error;
  }, []);

  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) return error;
    localStorage.removeItem('vv-sync-user');
    // The account no longer exists, so only this device needs signing out.
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (IS_NATIVE) return nativeGoogleSignIn();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    return error;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return { user, session, loading, signUp, signIn, signInWithGoogle, signOut, requestPasswordReset, setNewPassword, deleteAccount };
}
