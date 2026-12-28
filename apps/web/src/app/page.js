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
import { useAuth } from '../components/AuthContext';
import ThemeToggle from '../components/ThemeToggle';
import { api } from '../lib/api';

const SAMPLE_PREVIEW_DAYS = [
  { day: 'Mon', edits: 42, met: true },
  { day: 'Tue', edits: 65, met: true },
  { day: 'Wed', edits: 38, met: true },
  { day: 'Thu', edits: 84, met: true },
  { day: 'Fri', edits: 51, met: true },
  { day: 'Sat', edits: 14, met: false },
  { day: 'Sun', edits: 49, met: true }
];

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-2H12z"
      />
    </svg>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { user, loading, completeLogin } = useAuth();
  const [authConfig, setAuthConfig] = useState(null);
  const [mode, setMode] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');

  const [showDemo, setShowDemo] = useState(false);
  const [devHandle, setDevHandle] = useState('demo');
  const [devName, setDevName] = useState('Demo Developer');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace('/dashboard');
    }
  }, [loading, user, router]);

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
    <main className="min-h-screen text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/35 bg-gradient-to-br from-amber-500/20 to-indigo-500/20 text-[var(--accent-streak)] shadow-sm">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">Devora</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--pill-border)',
                color: 'var(--pill-text)'
              }}
              className="hidden rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex"
            >
              Activity-First · Zero Source Code Uploaded
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:py-16">
        <div className="space-y-8 lg:col-span-7">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
              Social Coding Consistency &amp; Habit Tracker
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.12]">
              Build daily coding consistency—
              <span className="dv-title-gradient">without sharing your source code.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--text-muted)]">
              Devora measures real editing momentum, modified files, and languages directly in VS Code or Neovim.
              Idle open windows never inflate streaks. Stay accountable with friends, co-op quests, and language drills.
            </p>
          </div>

          <div className="dv-surface rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Sample Weekly Cadence (Illustrative)
                </span>
                <h2 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">Standard Daily Threshold</h2>
              </div>
              <span
                style={{
                  backgroundColor: 'var(--amber-bg)',
                  borderColor: 'var(--amber-border)',
                  color: 'var(--amber-text)'
                }}
                className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold"
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                12d streak
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {SAMPLE_PREVIEW_DAYS.map((d) => (
                <div key={d.day} className="space-y-1.5 text-center">
                  <div
                    style={
                      d.met
                        ? {
                            backgroundColor: 'var(--emerald-bg)',
                            borderColor: 'var(--emerald-border)',
                            color: 'var(--emerald-text)'
                          }
                        : undefined
                    }
                    className={`flex h-16 items-end justify-center rounded-lg border p-2 transition-colors ${
                      d.met ? '' : 'dv-well text-[var(--text-muted)]'
                    }`}
                  >
                    <span className="font-mono-num text-xs font-semibold">{d.edits}</span>
                  </div>
                  <span className="block text-[11px] text-[var(--text-muted)]">{d.day}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[var(--text-muted)]">
              Default daily goal: <span className="font-mono-num font-semibold text-[var(--text-primary)]">30</span> edits ·{' '}
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">250</span> qualifying chars (anti-paste capped) ·{' '}
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">1</span> modified file.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="dv-surface dv-surface-hover rounded-xl p-4">
              <Code2 className="h-4 w-4 text-[var(--accent-goal)]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">Activity-First</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Distinguishes real edits and saves from passive cursor navigation.
              </p>
            </div>
            <div className="dv-surface dv-surface-hover rounded-xl p-4">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-indigo)]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">Hardened Auth</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Argon2id passwords, HttpOnly CSRF-protected sessions, and TOTP MFA.
              </p>
            </div>
            <div className="dv-surface dv-surface-hover rounded-xl p-4">
              <Users className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">Friend Streaks</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Shared streaks, co-op 7-day quests, and capped weekly boards.
              </p>
            </div>
          </div>
        </div>

        <div className="relative lg:col-span-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 -z-10 rounded-3xl bg-gradient-to-br from-indigo-500/20 via-sky-500/10 to-emerald-500/10 blur-2xl"
          />
          <div className="dv-surface rounded-2xl p-6">
            {mfaChallengeToken ? (
              <form onSubmit={handleMfaSubmit} className="space-y-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-eyebrow)]">
                    Two-Factor Verification
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Enter your authenticator code</h2>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Enter the 6-digit code from your authenticator app or an 8-character recovery code.
                  </p>
                </div>

                <div>
                  <label htmlFor="mfa-code" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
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
                    className="dv-input font-mono-num w-full rounded-lg px-3.5 py-2.5 text-sm"
                  />
                </div>

                {error && (
                  <p
                    style={{
                      backgroundColor: 'var(--error-bg)',
                      borderColor: 'var(--error-border)',
                      color: 'var(--error-text)'
                    }}
                    className="rounded-lg border px-3 py-2 text-xs"
                  >
                    {error}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="dv-btn-primary flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallengeToken('');
                      setError('');
                    }}
                    className="dv-btn-secondary rounded-lg px-3 py-2.5 text-xs font-medium"
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="dv-well flex rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                      mode === 'login'
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-all ${
                      mode === 'register'
                        ? 'bg-[var(--bg-surface-solid)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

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
                    className="dv-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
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
                    className="dv-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Github className="h-4 w-4" aria-hidden="true" />
                    <span>GitHub</span>
                  </button>
                </div>

                {authConfig && !authConfig.googleEnabled && !authConfig.githubEnabled && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    OAuth buttons activate automatically when <code className="text-[var(--text-secondary)]">GOOGLE_CLIENT_ID</code>{' '}
                    / <code className="text-[var(--text-secondary)]">GITHUB_CLIENT_ID</code> are set on Vercel.
                  </p>
                )}

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[var(--border-subtle)]" />
                  <span className="mx-3 flex-shrink text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    or with email
                  </span>
                  <div className="flex-grow border-t border-[var(--border-subtle)]" />
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {mode === 'register' ? (
                    <>
                      <div>
                        <label htmlFor="reg-email" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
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
                          className="dv-input w-full rounded-lg px-3.5 py-2 text-sm"
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="reg-handle" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                            Developer Handle
                          </label>
                          <input
                            id="reg-handle"
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            pattern="[a-zA-Z0-9_\-]{3,32}"
                            placeholder="maya_dev"
                            value={handle}
                            onChange={(e) => setHandle(e.target.value)}
                            className="dv-input w-full rounded-lg px-3.5 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                            Display Name
                          </label>
                          <input
                            id="reg-name"
                            type="text"
                            maxLength={64}
                            placeholder="Maya"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="dv-input w-full rounded-lg px-3.5 py-2 text-sm"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label htmlFor="login-id" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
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
                        className="dv-input w-full rounded-lg px-3.5 py-2 text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-pw" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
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
                        className="dv-input w-full rounded-lg py-2 pl-3.5 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p
                      style={{
                        backgroundColor: 'var(--error-bg)',
                        borderColor: 'var(--error-border)',
                        color: 'var(--error-text)'
                      }}
                      className="rounded-lg border px-3 py-2 text-xs"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="dv-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {busy ? 'Please wait...' : mode === 'register' ? 'Create Account' : 'Sign In'}
                  </button>
                </form>

                {authConfig?.devAuthEnabled && (
                  <div className="border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      onClick={() => setShowDemo(!showDemo)}
                      className="flex w-full items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
                            className="dv-input rounded-lg px-3 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            maxLength={64}
                            placeholder="Display name"
                            value={devName}
                            onChange={(e) => setDevName(e.target.value)}
                            className="dv-input rounded-lg px-3 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          style={{
                            backgroundColor: 'var(--amber-bg)',
                            borderColor: 'var(--amber-border)',
                            color: 'var(--amber-text)'
                          }}
                          className="w-full rounded-lg border px-3 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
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

      <footer className="border-t border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Devora never reads or uploads source code or credentials.
        </span>
      </footer>
    </main>
  );
}
