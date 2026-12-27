'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, setSessionToken } from '../../../../lib/api';

function CallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState('');

  useEffect(() => {
    const code = params.get('code');
    if (!code) {
      setError('Missing GitHub authorization code.');
      return;
    }
    const redirectUri = `${window.location.origin}/auth/github/callback`;
    api
      .githubCallback({ code, redirectUri })
      .then((res) => {
        setSessionToken(res.sessionToken);
        router.replace('/onboarding');
      })
      .catch((err) => setError(err.message));
  }, [params, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B0F14] px-4">
      <div className="max-w-md rounded-xl border border-[#1F2937] bg-[#11161D] p-6 text-center">
        {error ? (
          <div className="space-y-3">
            <h1 className="text-lg font-semibold text-white">Sign-in failed</h1>
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="rounded-lg border border-[#1F2937] px-4 py-2 text-sm text-white hover:bg-[#161C24]"
            >
              Return Home
            </button>
          </div>
        ) : (
          <p className="text-sm text-[#9CA3AF]">Completing GitHub sign-in...</p>
        )}
      </div>
    </main>
  );
}

export default function GithubCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0B0F14]" />}>
      <CallbackHandler />
    </Suspense>
  );
}
