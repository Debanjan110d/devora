'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

export default function OAuthCallbackView({ provider }) {
  const router = useRouter();
  const params = useSearchParams();
  const { completeLogin } = useAuth();
  const [error, setError] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const code = params.get('code');
    if (!code) {
      setError(`Missing ${provider} authorization code.`);
      return;
    }
    const redirectUri = `${window.location.origin}/auth/${provider.toLowerCase()}/callback`;
    const req =
      provider === 'Google'
        ? api.googleCallback({ code, redirectUri })
        : api.githubCallback({ code, redirectUri });

    req
      .then((res) => {
        if (res.mfaRequired) {
          setMfaChallengeToken(res.mfaChallengeToken);
          return;
        }
        completeLogin(res.user, res.sessionToken);
        router.replace('/onboarding');
      })
      .catch((err) => setError(err.message));
  }, [params, router, provider, completeLogin]);

  async function submitMfa(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.mfaChallenge(mfaChallengeToken, mfaCode.trim());
      completeLogin(res.user, res.sessionToken);
      router.replace('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="dv-surface w-full max-w-md rounded-2xl p-6 text-center">
        {mfaChallengeToken ? (
          <form onSubmit={submitMfa} className="space-y-4 text-left">
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Two-Factor Verification</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Enter your 6-digit authenticator code or recovery code to finish signing in.
            </p>
            <input
              type="text"
              required
              autoFocus
              placeholder="123456 or XXXX-XXXX"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              className="dv-input font-mono-num w-full rounded-lg px-3 py-2 text-sm"
            />
            {error && <p className="text-xs text-[var(--error-text)]">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="dv-btn-primary w-full rounded-lg py-2 text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Verifying...' : 'Complete Sign-In'}
            </button>
          </form>
        ) : error ? (
          <div className="space-y-3">
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">Sign-in failed</h1>
            <p className="text-sm text-[var(--error-text)]">{error}</p>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="dv-btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
            >
              Return Home
            </button>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">Completing {provider} sign-in...</p>
        )}
      </div>
    </main>
  );
}
