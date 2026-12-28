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
    <main className="flex min-h-screen items-center justify-center bg-[#06090F] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 text-center">
        {mfaChallengeToken ? (
          <form onSubmit={submitMfa} className="space-y-4 text-left">
            <h1 className="text-lg font-bold text-white">Two-Factor Verification</h1>
            <p className="text-xs text-[#94A3B8]">
              Enter your 6-digit authenticator code or recovery code to finish signing in.
            </p>
            <input
              type="text"
              required
              autoFocus
              placeholder="123456 or XXXX-XXXX"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {busy ? 'Verifying...' : 'Complete Sign-In'}
            </button>
          </form>
        ) : error ? (
          <div className="space-y-3">
            <h1 className="text-lg font-semibold text-white">Sign-in failed</h1>
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="rounded-lg border border-[#1E293B] px-4 py-2 text-sm text-white hover:bg-[#141C28]"
            >
              Return Home
            </button>
          </div>
        ) : (
          <p className="text-sm text-[#94A3B8]">Completing {provider} sign-in...</p>
        )}
      </div>
    </main>
  );
}
