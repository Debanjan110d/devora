'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Code2,
  Eye,
  EyeOff,
  Flame,
  Github,
  Lock,
  ShieldCheck,
  Users
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../components/AuthContext';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
    </svg>
  );
}

const SAMPLE_PREVIEW_DAYS = [
  { day: 'Mon', edits: 42, met: true },
  { day: 'Tue', edits: 38, met: true },
  { day: 'Wed', edits: 14, met: false },
  { day: 'Thu', edits: 51, met: true },
  { day: 'Fri', edits: 33, met: true },
  { day: 'Sat', edits: 47, met: true },
  { day: 'Sun', edits: 31, met: true }
];

export default function HomePage() {
  const router = useRouter();
  const { user, loading: authLoading, completeLogin } = useAuth();
  const [authConfig, setAuthConfig] = useState(null);
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const [showDemo, setShowDemo] = useState(false);
  const [devHandle, setDevHandle] = useState('');
  const [devName, setDevName] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    api
      .getAuthConfig()
      .then(setAuthConfig)
      .catch(() =>
        setAuthConfig({
          githubEnabled: false,
          googleEnabled: false,
          emailAuthEnabled: true,
          devAuthEnabled: false
        })
      );
  }, []);

  function startGithubOAuth() {
    if (!authConfig?.githubClientId) return;
    const redirectUri = `${window.location.origin}/auth/github/callback`;
    const url = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(
      authConfig.githubClientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=read:user`;
    window.location.href = url;
  }

  function startGoogleOAuth() {
    if (!authConfig?.googleClientId) return;
    const redirectUri = `${window.location.origin}/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: authConfig.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account'
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = await api.registerEmail({
          email: email.trim(),
          handle: handle.trim(),
          displayName: displayName.trim() || undefined,
          password
        });
        completeLogin(res.user, res.sessionToken);
        router.push('/onboarding');
      } else {
        const res = await api.loginEmail({
          identifier: identifier.trim(),
          password
        });
        if (res.mfaRequired) {
          setMfaChallengeToken(res.mfaChallengeToken);
          setMfaCode('');
          return;
        }
        completeLogin(res.user, res.sessionToken);
        router.push('/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.mfaChallenge(mfaChallengeToken, mfaCode.trim());
      completeLogin(res.user, res.sessionToken);
      router.push('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDevLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.devLogin(devHandle.trim(), devName.trim() || undefined);
      completeLogin(res.user, res.sessionToken);
      router.push('/onboarding');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#06090F] text-[#F1F5F9]">
      <header className="border-b border-[#1E293B] bg-[#06090F]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight text-white">Devora</span>
          </div>
          <span className="rounded-full border border-[#1E293B] bg-[#0D121A] px-3 py-1 text-xs font-medium text-[#94A3B8]">
            Activity-First · Zero Source Code Uploaded
          </span>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-start lg:py-16">
        {/* Left column: Clear product value + preview */}
        <div className="space-y-8 lg:col-span-7">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">
              Social Coding Consistency &amp; Habit Tracker
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Build daily coding consistency—without sharing your source code.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#94A3B8]">
              Devora measures real editing momentum, modified files, and languages directly in VS Code or Neovim.
              Idle open windows never inflate streaks. Stay accountable with friends, co-op quests, and language drills.
            </p>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Sample Weekly Cadence (Illustrative)
                </span>
                <h2 className="mt-0.5 text-base font-semibold text-white">Standard Daily Threshold</h2>
              </div>
              <span className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
                <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                12d streak
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {SAMPLE_PREVIEW_DAYS.map((d) => (
                <div key={d.day} className="space-y-1.5 text-center">
                  <div
                    className={`flex h-16 items-end justify-center rounded-lg border p-2 ${
                      d.met
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-[#1E293B] bg-[#141C28] text-[#94A3B8]'
                    }`}
                  >
                    <span className="font-mono-num text-xs font-semibold">{d.edits}</span>
                  </div>
                  <span className="block text-[11px] text-[#94A3B8]">{d.day}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#94A3B8]">
              Default daily goal: <span className="font-mono-num text-[#E2E8F0]">30</span> edits ·{' '}
              <span className="font-mono-num text-[#E2E8F0]">250</span> qualifying chars (anti-paste capped) ·{' '}
              <span className="font-mono-num text-[#E2E8F0]">1</span> modified file.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#1E293B] bg-[#0D121A] p-4">
              <Code2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">Activity-First</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                Distinguishes real edits and saves from passive cursor navigation.
              </p>
            </div>
            <div className="rounded-xl border border-[#1E293B] bg-[#0D121A] p-4">
              <ShieldCheck className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">Hardened Auth</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                Argon2id passwords, HttpOnly CSRF-protected sessions, and TOTP MFA.
              </p>
            </div>
            <div className="rounded-xl border border-[#1E293B] bg-[#0D121A] p-4">
              <Users className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-white">Friend Streaks</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                Shared streaks, co-op 7-day quests, and capped weekly boards.
              </p>
            </div>
          </div>
        </div>

        {/* Right column: Unified Auth Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 shadow-2xl shadow-black/40">
            {mfaChallengeToken ? (
              <form onSubmit={handleMfaSubmit} className="space-y-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                    Two-Factor Verification
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-white">Enter your authenticator code</h2>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Enter the 6-digit code from your authenticator app or an 8-character recovery code.
                  </p>
                </div>

                <div>
                  <label htmlFor="mfa-code" className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Verification Code
                  </label>
                  <input
                    id="mfa-code"
                    type="text"
                    required
                    autoFocus
                    placeholder="123456 or XXXX-XXXX"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallengeToken('');
                      setError('');
                    }}
                    className="rounded-lg border border-[#1E293B] px-3 py-2.5 text-xs font-medium text-[#94A3B8] hover:text-white"
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="flex rounded-xl border border-[#1E293B] bg-[#06090F] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                      mode === 'login' ? 'bg-[#141C28] text-white' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                      mode === 'register' ? 'bg-[#141C28] text-white' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {/* OAuth Providers */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!authConfig?.googleEnabled}
                    onClick={startGoogleOAuth}
                    title={
                      authConfig?.googleEnabled
                        ? 'Continue with Google'
                        : 'Set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET on API to enable Google OAuth'
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#1E293B] bg-[#141C28] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[#334155] hover:bg-[#1A2434] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <GoogleIcon />
                    <span>Google</span>
                  </button>

                  <button
                    type="button"
                    disabled={!authConfig?.githubEnabled}
                    onClick={startGithubOAuth}
                    title={
                      authConfig?.githubEnabled
                        ? 'Continue with GitHub'
                        : 'Set GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET on API to enable GitHub OAuth'
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#1E293B] bg-[#141C28] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[#334155] hover:bg-[#1A2434] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Github className="h-4 w-4" aria-hidden="true" />
                    <span>GitHub</span>
                  </button>
                </div>

                {authConfig && !authConfig.googleEnabled && !authConfig.githubEnabled && (
                  <p className="text-[11px] text-[#94A3B8]">
                    OAuth buttons activate automatically when <code className="text-[#CBD5E1]">GOOGLE_CLIENT_ID</code>{' '}
                    / <code className="text-[#CBD5E1]">GITHUB_CLIENT_ID</code> are added to Vercel environment variables.
                  </p>
                )}

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#1E293B]" />
                  <span className="mx-3 flex-shrink text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                    or with email
                  </span>
                  <div className="flex-grow border-t border-[#1E293B]" />
                </div>

                {/* Email / Argon2id Form */}
                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {mode === 'register' ? (
                    <>
                      <div>
                        <label htmlFor="reg-email" className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                          Email Address
                        </label>
                        <input
                          id="reg-email"
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="reg-handle" className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                            Developer Handle
                          </label>
                          <input
                            id="reg-handle"
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            pattern="[a-zA-Z0-9_-]{3,32}"
                            placeholder="maya_dev"
                            value={handle}
                            onChange={(e) => setHandle(e.target.value)}
                            className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                            Display Name
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            maxLength={64}
                            placeholder="Maya"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label htmlFor="login-id" className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                        Email or Handle
                      </label>
                      <input
                        id="login-id"
                        type="text"
                        required
                        autoComplete="username"
                        placeholder="you@example.com or maya"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-pw" className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="auth-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 10 : 1}
                        maxLength={128}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        placeholder={mode === 'register' ? 'Min 10 chars (letter + number/symbol)' : 'Enter password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] py-2 pl-3.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2 text-[#94A3B8] hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
                  >
                    {busy
                      ? 'Please wait...'
                      : mode === 'register'
                      ? 'Create Account'
                      : 'Sign In'}
                  </button>
                </form>

                {authConfig?.devAuthEnabled && (
                  <div className="border-t border-[#1E293B] pt-3">
                    <button
                      type="button"
                      onClick={() => setShowDemo(!showDemo)}
                      className="flex w-full items-center justify-between text-xs font-medium text-[#94A3B8] hover:text-white"
                    >
                      <span>Quick Demo Sign-In (Testing Mode)</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${showDemo ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {showDemo && (
                      <form onSubmit={handleDevLogin} className="mt-3 space-y-2.5">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            placeholder="Handle (e.g. demo)"
                            value={devHandle}
                            onChange={(e) => setDevHandle(e.target.value)}
                            className="rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                          />
                          <input
                            type="text"
                            maxLength={64}
                            placeholder="Display name"
                            value={devName}
                            onChange={(e) => setDevName(e.target.value)}
                            className="rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                        >
                          Continue with Demo Handle
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#1E293B] py-6 text-center text-xs text-[#94A3B8]">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Devora never reads or uploads source code or credentials.
        </span>
      </footer>
    </main>
  );
}
