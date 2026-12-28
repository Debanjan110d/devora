'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, Eye, EyeOff, Github, Lock } from 'lucide-react';
import { useAuth } from './AuthContext';
import DevoraLogo from './DevoraLogo';
import ThemeToggle from './ThemeToggle';
import { api } from '../lib/api';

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

export default function AuthFormCard({ defaultMode = 'login' }) {
  const router = useRouter();
  const { user, loading, completeLogin } = useAuth();
  const [authConfig, setAuthConfig] = useState(null);
  const [mode, setMode] = useState(defaultMode === 'register' ? 'register' : 'login');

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
  const skipAutoRedirectRef = useRef(false);

  useEffect(() => {
    if (!loading && user && !skipAutoRedirectRef.current) {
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
        skipAutoRedirectRef.current = true;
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
      skipAutoRedirectRef.current = true;
      completeLogin(res.user, res.sessionToken);
      router.push('/onboarding');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Devora</span>
        </Link>
        <ThemeToggle />
      </div>

      <section className="mx-auto my-8 w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <DevoraLogo showWordmark showTagline badge size="lg" />
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {mode === 'register'
              ? 'Create your developer account to track streaks and pair your IDE.'
              : 'Welcome back. Sign in to view your consistency heatmap and quests.'}
          </p>
        </div>

        <div className="dv-surface rounded-2xl p-6 sm:p-7">
          {mfaChallengeToken ? (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-eyebrow)]">
                  Two-Factor Verification
                </span>
                <h1 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Enter your authenticator code</h1>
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

              {(authConfig?.googleEnabled || authConfig?.githubEnabled) && (
                <>
                  <div
                    className={`grid gap-2.5 ${
                      authConfig.googleEnabled && authConfig.githubEnabled ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    {authConfig.googleEnabled && (
                      <button
                        type="button"
                        onClick={startGoogleOAuth}
                        className="dv-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold"
                      >
                        <GoogleIcon />
                        <span>Continue with Google</span>
                      </button>
                    )}

                    {authConfig.githubEnabled && (
                      <button
                        type="button"
                        onClick={startGithubOAuth}
                        className="dv-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold"
                      >
                        <Github className="h-4 w-4" aria-hidden="true" />
                        <span>Continue with GitHub</span>
                      </button>
                    )}
                  </div>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-[var(--border-subtle)]" />
                    <span className="mx-3 flex-shrink text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      or with email
                    </span>
                    <div className="flex-grow border-t border-[var(--border-subtle)]" />
                  </div>
                </>
              )}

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
                    <span>Sandbox Demo Sign-In</span>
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
                        Continue with Sandbox Handle
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Argon2id password hashing · HttpOnly CSRF sessions · Zero source code synced</span>
      </footer>
    </main>
  );
}
