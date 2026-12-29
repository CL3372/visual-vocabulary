import { useEffect, useState } from 'react';
import { X, Mail, Lock, LogIn, UserPlus, Cloud, KeyRound } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { SHOW_GOOGLE_SIGN_IN } from '../lib/supabase';

type Mode = 'signin' | 'signup' | 'forgot' | 'newpassword';

interface Props { onClose: () => void; initialMode?: Mode; initialError?: string }

const TITLES: Record<Mode, string> = {
  signin: 'Sign in to sync',
  signup: 'Create account',
  forgot: 'Reset your password',
  newpassword: 'Choose a new password',
};

const INTRO: Record<Mode, string> = {
  signin: 'Your streak, favourites and progress will sync across all your devices.',
  signup: 'Your streak, favourites and progress will sync across all your devices.',
  forgot: "Enter your email and we'll send you a link to choose a new password.",
  newpassword: 'Use at least 6 characters.',
};

const SUBMIT: Record<Mode, string> = {
  signin: 'Sign in',
  signup: 'Create account',
  forgot: 'Send reset link',
  newpassword: 'Save new password',
};

const ICONS = { signin: LogIn, signup: UserPlus, forgot: Mail, newpassword: KeyRound };

const fieldStyle = { background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' };
const fieldClass = 'w-full pl-9 pr-3 py-3 rounded-2xl text-base outline-none';

export function AuthModal({ onClose, initialMode = 'signin', initialError = '' }: Props) {
  const { user, signIn, signUp, signInWithGoogle, requestPasswordReset, setNewPassword } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  // In the apps, Google sign-in finishes in the background: close when it has.
  useEffect(() => {
    if (user && mode !== 'newpassword') onClose();
  }, [user, mode, onClose]);

  useEffect(() => {
    const onError = (e: Event) => setError((e as CustomEvent<string>).detail);
    window.addEventListener('vv-auth-error', onError);
    return () => window.removeEventListener('vv-auth-error', onError);
  }, []);

  function switchTo(next: Mode) { setMode(next); setError(''); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const err =
        mode === 'signin' ? await signIn(email, password)
        : mode === 'signup' ? await signUp(email, password)
        : mode === 'forgot' ? await requestPasswordReset(email)
        : await setNewPassword(password);
      if (err) { setError(err.message); return; }
      if (mode === 'signup' || mode === 'forgot') { setDone(true); return; }
      onClose();
    } catch {
      setError('Something went wrong. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError('');
    try {
      const err = await signInWithGoogle();
      if (err) setError(err.message);
    } catch {
      setError('Google sign-in could not open. Please try again.');
    }
  }

  const SubmitIcon = ICONS[mode];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }} onClick={mode === 'newpassword' ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-label={TITLES[mode]}
        className="rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden slide-up"
        style={{ background: 'var(--surface)' }} onClick={e => e.stopPropagation()}>

        <div className="px-6 pt-6 pb-2">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Cloud className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                {done ? 'Check your email' : TITLES[mode]}
              </h2>
            </div>
            <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-full"
              style={{ background: 'var(--surface2)', color: 'var(--text2)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>

          {done ? (
            <div className="py-6 text-center">
              <div className="text-5xl mb-3">📧</div>
              <p className="text-sm" style={{ color: 'var(--text2)' }}>
                {mode === 'signup' ? (
                  <>We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account, then come back here and sign in.</>
                ) : (
                  <>If <strong>{email}</strong> has a LexPix account, a link to choose a new password is on its way.</>
                )}
              </p>
              <p className="text-sm mt-3" style={{ color: 'var(--text2)' }}>
                Can't find it? Look in your <strong>junk or spam</strong> folder. It comes from LexPix and can take a few minutes.
              </p>
              <button onClick={onClose}
                className="mt-4 w-full py-3 rounded-2xl font-bold text-sm"
                style={{ background: 'var(--accent)', color: '#fff' }}>
                Got it
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>{INTRO[mode]}</p>

              {SHOW_GOOGLE_SIGN_IN && (mode === 'signin' || mode === 'signup') && (
                <>
                  <button onClick={handleGoogle}
                    className="w-full py-3 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 mb-3 transition-all active:scale-95"
                    style={fieldStyle}>
                    <span className="text-base">🌐</span> Continue with Google
                  </button>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
                    <span className="text-xs" style={{ color: 'var(--text3)' }}>or</span>
                    <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-2">
                {mode !== 'newpassword' && (
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text3)' }} />
                    <input type="email" placeholder="Email" aria-label="Email" autoComplete="email" value={email}
                      onChange={e => setEmail(e.target.value)} required
                      className={fieldClass} style={fieldStyle} />
                  </div>
                )}
                {mode !== 'forgot' && (
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text3)' }} />
                    <input type="password" value={password}
                      placeholder={mode === 'newpassword' ? 'New password' : 'Password'}
                      aria-label={mode === 'newpassword' ? 'New password' : 'Password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      onChange={e => setPassword(e.target.value)} required minLength={6}
                      className={fieldClass} style={fieldStyle} />
                  </div>
                )}

                {error && <p role="alert" className="text-xs px-1" style={{ color: '#ef4444' }}>{error}</p>}

                <button type="submit" disabled={loading}
                  className="w-full py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                  style={{ background: 'var(--accent)', color: '#fff' }}>
                  <SubmitIcon className="w-4 h-4" />
                  {loading ? 'Loading…' : SUBMIT[mode]}
                </button>
              </form>

              {mode === 'signin' && (
                <button onClick={() => switchTo('forgot')}
                  className="w-full text-center text-sm pt-3" style={{ color: 'var(--accent)' }}>
                  Forgot your password?
                </button>
              )}
              {mode === 'newpassword' ? <div className="h-4" /> : (
                <button onClick={() => switchTo(mode === 'signin' ? 'signup' : 'signin')}
                  className="w-full text-center text-sm py-3 mt-1 transition-colors"
                  style={{ color: 'var(--text2)' }}>
                  {mode === 'signin' ? "Don't have an account? Sign up"
                    : mode === 'signup' ? 'Already have an account? Sign in' : 'Back to sign in'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
