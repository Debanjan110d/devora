'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, FileCode2, Flame, Save, Sparkles, Terminal } from 'lucide-react';
import Heatmap from '../../../components/Heatmap';
import LanguageBars from '../../../components/LanguageBars';
import { useAuth } from '../../../components/AuthContext';
import { api } from '../../../lib/api';
import { formatNumber } from '../../../lib/heatmap';

export default function DashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [range, setRange] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    api
      .getOverview(range)
      .then((ov) => {
        if (!active) return;
        setOverview(ov);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, user]);

  const today = overview?.today;
  const streak = overview?.streak;
  const editsPct = user && today ? Math.min(100, Math.round((today.editEventCount / user.goalMinEdits) * 100)) : 0;
  const charsPct = user && today ? Math.min(100, Math.round((today.qualifyingChars / user.goalMinChars) * 100)) : 0;
  const filesPct = user && today ? Math.min(100, Math.round((today.filesModifiedEst / user.goalMinFiles) * 100)) : 0;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">Productivity Overview</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            {user ? `Welcome back, ${user.displayName}` : 'Dashboard'}
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[#1E293B] bg-[#0D121A] p-1">
          {['7d', '30d', '365d'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                range === r ? 'bg-[#141C28] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
      )}

      {!overview && loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-[#1E293B] bg-[#0D121A]" />
          ))}
        </div>
      ) : (
        overview &&
        user && (
          <>
            {overview.totals.totalEdits === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5">
                <div className="flex items-start gap-3">
                  <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-white">Connect your IDE to start recording coding activity</h2>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Download the Devora VS Code `.vsix` extension and pair with a scoped token—your source code never leaves your machine.
                    </p>
                  </div>
                </div>
                <Link
                  href="/onboarding"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
                >
                  Connect IDE
                </Link>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
                  <span>CURRENT STREAK</span>
                  <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                  {streak.currentStreak} <span className="text-base font-normal text-[#94A3B8]">days</span>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Best: {streak.longestStreak}d · Total: {streak.totalQualifyingDays}d
                </p>
              </div>

              <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
                  <span>TODAY&apos;S GOAL</span>
                  <CheckCircle2
                    className={`h-4 w-4 ${today.goalMet ? 'text-emerald-400' : 'text-[#94A3B8]'}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                  {today.goalMet ? 'Completed' : `${Math.round((editsPct + charsPct + filesPct) / 3)}%`}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[#94A3B8]">
                  {today.editEventCount}/{user.goalMinEdits} edits · {today.qualifyingChars}/{user.goalMinChars} chars
                </p>
              </div>

              <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
                  <span>WINDOW EDITS ({range.toUpperCase()})</span>
                  <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                  {formatNumber(overview.totals.totalEdits)}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[#94A3B8]">
                  +{formatNumber(overview.totals.totalCharactersAdded)} / -
                  {formatNumber(overview.totals.totalCharactersDeleted)} chars
                </p>
              </div>

              <div className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-5">
                <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
                  <span>FILES &amp; SAVES ({range.toUpperCase()})</span>
                  <Save className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                </div>
                <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                  {formatNumber(overview.totals.totalFilesModified)}
                </div>
                <p className="font-mono-num mt-1 text-xs text-[#94A3B8]">
                  {formatNumber(overview.totals.totalSaves)} saves · {overview.totals.qualifyingDays} qualifying days
                </p>
              </div>
            </div>

            <section className="rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white">Coding Consistency Calendar</h2>
                  <p className="text-xs text-[#94A3B8]">
                    Daily squares reflect qualifying coding activity in {user.timezone}.
                  </p>
                </div>
                <Link
                  href="/onboarding"
                  className="rounded-lg border border-[#1E293B] bg-[#141C28] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] transition-colors hover:border-[#334155]"
                >
                  IDE Setup
                </Link>
              </div>

              <Heatmap days={overview.days} endDate={today.localDate} goalMinEdits={user.goalMinEdits} />
            </section>

            <div className="grid gap-6 lg:grid-cols-12">
              <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">Today&apos;s Threshold Breakdown</h2>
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
                      <span className="text-[#CBD5E1]">{m.label}</span>
                      <span className="font-mono-num text-[#94A3B8]">
                        {m.current} / {m.target}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#141C28]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          m.pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.max(2, m.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
                <p className="pt-1 text-xs text-[#94A3B8]">
                  Navigation events today:{' '}
                  <span className="font-mono-num text-[#F1F5F9]">{today.navigationEvents}</span> (context only; does not count toward goal).
                </p>
              </section>

              <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 lg:col-span-7">
                <h2 className="text-base font-semibold text-white">Languages ({range.toUpperCase()})</h2>
                <LanguageBars languages={overview.languages} />
              </section>
            </div>
          </>
        )
      )}
    </main>
  );
}
