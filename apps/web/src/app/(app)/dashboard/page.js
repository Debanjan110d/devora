'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, FileCode2, Flame, Save, Sparkles, Terminal } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import Heatmap from '../../../components/Heatmap';
import LanguageBars from '../../../components/LanguageBars';
import { api } from '../../../lib/api';
import { formatNumber } from '../../../lib/heatmap';

export default function DashboardPage() {
  const { user, setUser } = useAuth();
  const [range, setRange] = useState('30d');
  const [overview, setOverview] = useState(null);
  const [streak, setStreak] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async (selectedRange) => {
    setError('');
    try {
      const [me, ov, st] = await Promise.all([
        api.getMe(),
        api.getOverview(selectedRange),
        api.getStreak()
      ]);
      setUser(me);
      setOverview(ov);
      setStreak(st);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    if (user) {
      fetchOverview(range);
    }
  }, [user?.id, range, fetchOverview]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = overview?.today;
  const editsPct = today ? Math.min(100, Math.round((today.editEventCount / Math.max(1, user?.goalMinEdits || 30)) * 100)) : 0;
  const charsPct = today ? Math.min(100, Math.round((today.qualifyingChars / Math.max(1, user?.goalMinChars || 250)) * 100)) : 0;
  const filesPct = today ? Math.min(100, Math.round((today.filesModifiedEst / Math.max(1, user?.goalMinFiles || 1)) * 100)) : 0;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
            Productivity Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Welcome back, {user?.displayName || 'Developer'}
          </h1>
        </div>

        <div className="dv-surface flex items-center gap-1 rounded-xl p-1" role="group" aria-label="Time range">
          {['7d', '30d', '365d'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition-all ${
                range === r
                  ? 'dv-btn-primary'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          style={{
            backgroundColor: 'var(--error-bg)',
            borderColor: 'var(--error-border)',
            color: 'var(--error-text)'
          }}
          className="rounded-xl border p-4 text-sm"
        >
          {error}
        </div>
      )}

      {!overview && loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="dv-surface h-28 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : (
        overview &&
        user && (
          <>
            {overview.totals.totalEdits === 0 && (
              <div
                style={{
                  backgroundColor: 'var(--sky-bg)',
                  borderColor: 'var(--sky-border)'
                }}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 backdrop-blur-md"
              >
                <div className="flex items-start gap-3">
                  <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-sky)]" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Connect your IDE to start recording coding activity
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Download the Devora VS Code <code className="text-[var(--text-secondary)]">.vsix</code> extension and pair with a scoped token—your source code never leaves your machine.
                    </p>
                  </div>
                </div>
                <Link
                  href="/onboarding"
                  className="dv-btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Connect IDE
                </Link>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="dv-surface dv-surface-hover relative overflow-hidden rounded-2xl p-5">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-500/80 via-orange-400/70 to-transparent" />
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                  <span>CURRENT STREAK</span>
                  <Flame className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-[var(--text-primary)]">
                  {streak.currentStreak} <span className="text-base font-normal text-[var(--text-muted)]">days</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Best: {streak.longestStreak}d · Total: {streak.totalQualifyingDays}d
                </p>
              </div>

              <div className="dv-surface dv-surface-hover relative overflow-hidden rounded-2xl p-5">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-500/80 via-teal-400/70 to-transparent" />
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                  <span>TODAY&apos;S GOAL</span>
                  <CheckCircle2
                    className={`h-4 w-4 ${today.goalMet ? 'text-[var(--accent-goal)]' : 'text-[var(--text-muted)]'}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-[var(--text-primary)]">
                  {today.goalMet ? 'Completed' : `${Math.round((editsPct + charsPct + filesPct) / 3)}%`}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[var(--text-muted)]">
                  {today.editEventCount}/{user.goalMinEdits} edits · {today.qualifyingChars}/{user.goalMinChars} chars
                </p>
              </div>

              <div className="dv-surface dv-surface-hover relative overflow-hidden rounded-2xl p-5">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-indigo-500/80 via-sky-400/70 to-transparent" />
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                  <span>WINDOW EDITS ({range.toUpperCase()})</span>
                  <Sparkles className="h-4 w-4 text-[var(--accent-indigo)]" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-[var(--text-primary)]">
                  {formatNumber(overview.totals.totalEdits)}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[var(--text-muted)]">
                  +{formatNumber(overview.totals.totalCharactersAdded)} / -
                  {formatNumber(overview.totals.totalCharactersDeleted)} chars
                </p>
              </div>

              <div className="dv-surface dv-surface-hover relative overflow-hidden rounded-2xl p-5">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-sky-500/80 via-indigo-400/70 to-transparent" />
                <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
                  <span>FILES &amp; SAVES ({range.toUpperCase()})</span>
                  <Save className="h-4 w-4 text-[var(--accent-sky)]" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-[var(--text-primary)]">
                  {formatNumber(overview.totals.totalFilesModified)}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[var(--text-muted)]">
                  {formatNumber(overview.totals.totalSaves)} saves · {overview.totals.qualifyingDays} qualifying days
                </p>
              </div>
            </div>

            <section className="dv-surface min-w-0 overflow-hidden rounded-2xl p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">Coding Consistency Calendar</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Daily squares reflect qualifying coding activity in {user.timezone}.
                  </p>
                </div>
                <Link
                  href="/onboarding"
                  className="dv-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                >
                  IDE Setup
                </Link>
              </div>

              <Heatmap days={overview.days} endDate={today.localDate} goalMinEdits={user.goalMinEdits} />
            </section>

            <div className="grid gap-6 lg:grid-cols-12">
              <section className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">Today&apos;s Threshold Breakdown</h2>
                </div>

                {[
                  {
                    label: 'Meaningful Edit Events',
                    current: today.editEventCount,
                    target: user.goalMinEdits,
                    pct: editsPct
                  },
                  {
                    label: 'Qualifying Characters (anti-paste capped)',
                    current: today.qualifyingChars,
                    target: user.goalMinChars,
                    pct: charsPct
                  },
                  {
                    label: 'Modified Files',
                    current: today.filesModifiedEst,
                    target: user.goalMinFiles,
                    pct: filesPct
                  }
                ].map((m) => (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{m.label}</span>
                      <span className="font-mono-num text-[var(--text-muted)]">
                        {m.current} / {m.target}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          m.pct >= 100
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                            : 'bg-gradient-to-r from-indigo-500 to-sky-400'
                        }`}
                        style={{ width: `${Math.max(2, m.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
                <p className="pt-1 text-xs text-[var(--text-muted)]">
                  Navigation events today:{' '}
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">{today.navigationEvents}</span>{' '}
                  (context only; does not count toward goal).
                </p>
              </section>

              <section className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-7">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Languages ({range.toUpperCase()})</h2>
                <LanguageBars languages={overview.languages} />
              </section>
            </div>
          </>
        )
      )}
    </main>
  );
}
