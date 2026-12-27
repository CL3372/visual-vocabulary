import { useState } from 'react';
import { X, LogOut, Trash2, UserRound } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface Props { onClose: () => void }

export function AccountModal({ onClose }: Props) {
  const { user, signOut, deleteAccount } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignOut() {
    setBusy(true);
    await signOut();
    onClose();
  }

  async function handleDelete() {
    setBusy(true);
    setError('');
    const err = await deleteAccount();
    setBusy(false);
    if (err) { setError('Your account could not be deleted. Check your connection and try again.'); return; }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Your account"
        className="rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden slide-up p-6"
        style={{ background: 'var(--surface)' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <UserRound className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
              {confirming ? 'Delete your account?' : 'Your account'}
            </h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-full"
            style={{ background: 'var(--surface2)', color: 'var(--text2)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirming ? (
          <>
            <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>
              This permanently deletes your account and the progress saved to it. It cannot be undone.
            </p>
            <p className="text-sm mb-4" style={{ color: 'var(--text2)' }}>
              It does not cancel a Pro subscription. Cancel that first in the App Store, Google Play,
              or by contacting us if you paid on the website.
            </p>
            {error && <p role="alert" className="text-xs mb-3" style={{ color: '#ef4444' }}>{error}</p>}
            <button onClick={handleDelete} disabled={busy}
              className="w-full py-3 rounded-2xl font-bold text-sm disabled:opacity-60"
              style={{ background: '#dc2626', color: '#fff' }}>
              {busy ? 'Deleting…' : 'Delete my account'}
            </button>
            <button onClick={() => setConfirming(false)} disabled={busy}
              className="w-full py-3 mt-1 text-sm font-semibold" style={{ color: 'var(--text2)' }}>
              Keep my account
            </button>
          </>
        ) : (
          <>
            <p className="text-sm mb-4 break-words" style={{ color: 'var(--text2)' }}>
              Signed in as <strong>{user?.email}</strong>
            </p>
            <button onClick={handleSignOut} disabled={busy}
              className="w-full py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
              <LogOut className="w-4 h-4" /> Sign out
            </button>
            <button onClick={() => setConfirming(true)}
              className="w-full py-3 mt-1 text-sm font-semibold flex items-center justify-center gap-2"
              style={{ color: '#dc2626' }}>
              <Trash2 className="w-4 h-4" /> Delete account
            </button>
          </>
        )}
      </div>
    </div>
  );
}
