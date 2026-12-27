'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Code2, Flame, Github, Lock, ShieldCheck, Users } from 'lucide-react';
import { api, getSessionToken, setSessionToken } from '../lib/api';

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
  const [authConfig, setAuthConfig] = useState(null);
  const [devHandle, setDevHandle] = useState('');
  const [devName, setDevName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getSessionToken()) {
      router.replace('/dashboard');
      return;
    }
    api
      .getAuthConfig()
      .then(setAuthConfig)
      .catch(() => setAuthConfig({ githubEnabled: false, devAuthEnabled: false }));
  }, [router]);

  function startGithubOAuth() {
    if (!authConfig?.githubClientId) return;
    const redirectUri = `${window.location.origin}/auth/github/callback`;
    const url = `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(
      authConfig.githubClientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=read:user`;
    window.location.href = url;
  }

  async function handleDevLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.devLogin(devHandle.trim(), devName.trim() || undefined);
      setSessionToken(res.sessionToken);
      router.push('/onboarding');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0B0F14] text-[#E5E7EB]">
      <header className="border-b border-[#1F2937]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>Duo Pulse</span>
          </div>
          <span className="rounded-full border border-[#1F2937] bg-[#11161D] px-3 py-1 text-xs font-medium text-[#9CA3AF]">
            Activity-First · Strict Privacy Default
          </span>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Developer Habit &amp; Accountability Platform
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Build daily coding consistency with friends—without uploading your code.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#9CA3AF]">
            Duo Pulse tracks meaningful editing activity, modified files, and languages directly in VS Code.
            Leaving an editor open overnight never counts toward your streak. Connect with friends for shared
            Friend Streaks and weekly consistency boards.
          </p>

          <div className="space-y-4 pt-2">
            {authConfig?.githubEnabled && (
              <button
                type="button"
                onClick={startGithubOAuth}
                className="inline-flex items-center gap-2.5 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                <span>Sign in with GitHub</span>
              </button>
            )}

            {authConfig?.devAuthEnabled && (
              <form
                onSubmit={handleDevLogin}
                className="max-w-md space-y-3 rounded-xl border border-[#1F2937] bg-[#11161D] p-4"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Local Development Sign-In
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    placeholder="Handle (e.g. maya)"
                    value={devHandle}
                    onChange={(e) => setDevHandle(e.target.value)}
                    className="rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="Display name"
                    value={devName}
                    onChange={(e) => setDevName(e.target.value)}
                    className="rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-red-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                >
                  {busy ? 'Signing in...' : 'Continue to Dashboard'}
                </button>
              </form>
            )}

            {authConfig && !authConfig.githubEnabled && !authConfig.devAuthEnabled && (
              <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-4 text-sm text-[#9CA3AF]">
                Configure <code className="text-white">GITHUB_CLIENT_ID</code> /{' '}
                <code className="text-white">GITHUB_CLIENT_SECRET</code> or{' '}
                <code className="text-white">ENABLE_DEV_AUTH=true</code> on the Rust API to sign in.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Sample Preview (Illustrative Data)
                </span>
                <h2 className="mt-1 text-lg font-semibold text-white">Weekly Consistency</h2>
              </div>
              <span className="font-mono-num inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-400">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                12d streak
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {SAMPLE_PREVIEW_DAYS.map((d) => (
                <div key={d.day} className="space-y-1.5 text-center">
                  <div
                    className={`flex h-16 items-end justify-center rounded-md border p-1.5 ${
                      d.met
                        ? 'border-emerald-500/40 bg-emerald-500/15'
                        : 'border-[#1F2937] bg-[#161C24]'
                    }`}
                  >
                    <span className="font-mono-num text-xs font-medium text-[#E5E7EB]">{d.edits}</span>
                  </div>
                  <span className="block text-[11px] text-[#9CA3AF]">{d.day}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#9CA3AF]">
              Standard goal: 30 meaningful edits, 250 qualifying characters, and 1 modified file per day.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-[#1F2937] bg-[#0E1319]">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
            <Code2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <h3 className="mt-3 text-base font-semibold text-white">Activity-First Metrics</h3>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              Distinguishes real edits and saves from cursor navigation and passive open windows, with anti-paste capping.
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
            <ShieldCheck className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <h3 className="mt-3 text-base font-semibold text-white">Strict Privacy Default</h3>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              Zero source code, zero clipboard reads, zero absolute paths, and opt-in sync. Sensitive files like <code>.env</code> are dropped locally.
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
            <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
            <h3 className="mt-3 text-base font-semibold text-white">Peer Accountability</h3>
            <p className="mt-1.5 text-sm text-[#9CA3AF]">
              Share Friend Streaks, celebrate milestones with kudos, and compare weekly qualifying days on bounded friend leaderboards.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#1F2937] py-6 text-center text-xs text-[#9CA3AF]">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Duo Pulse never reads or uploads file contents.
        </span>
      </footer>
    </main>
  );
}
