'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, FileCode2, Flame, Save, Sparkles } from 'lucide-react';
import Navbar from '../../components/Navbar';
import Heatmap from '../../components/Heatmap';
import LanguageBars from '../../components/LanguageBars';
import { api, getSessionToken } from '../../lib/api';
import { formatNumber } from '../../lib/heatmap';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [overview, setOverview] = useState(null);
  const [range, setRange] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getSessionToken()) {
      router.replace('/');
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([api.getMe(), api.getOverview(range)])
      .then(([me, ov]) => {
        if (!active) return;
        setUser(me);
        setOverview(ov);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          router.replace('/');
        } else {
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, router]);

  const today = overview?.today;
  const streak = overview?.streak;
  const editsPct = user && today ? Math.min(100, Math.round((today.editEventCount / user.goalMinEdits) * 100)) : 0;
  const charsPct = user && today ? Math.min(100, Math.round((today.qualifyingChars / user.goalMinChars) * 100)) : 0;
  const filesPct = user && today ? Math.min(100, Math.round((today.filesModifiedEst / user.goalMinFiles) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#9CA3AF]">Productivity Overview</p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              {user ? `Welcome back, ${user.displayName}` : 'Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {['7d', '30d', '365d'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  range === r
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-[#1F2937] bg-[#11161D] text-[#9CA3AF] hover:text-white'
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

        {loading && !overview ? (
          <div className="grid gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl border border-[#1F2937] bg-[#11161D]" />
            ))}
          </div>
        ) : (
          overview &&
          user && (
            <>
              {/* Top KPI row */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
                    <span>CURRENT STREAK</span>
                    <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  </div>
                  <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                    {streak.currentStreak} <span className="text-base font-normal text-[#9CA3AF]">days</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9CA3AF]">
                    Best: {streak.longestStreak}d · Total qualifying: {streak.totalQualifyingDays}d
                  </p>
                </div>

                <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
                    <span>TODAY&apos;S GOAL</span>
                    <CheckCircle2
                      className={`h-4 w-4 ${today.goalMet ? 'text-emerald-400' : 'text-[#9CA3AF]'}`}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                    {today.goalMet ? 'Completed' : `${Math.round((editsPct + charsPct + filesPct) / 3)}%`}
                  </div>
                  <p className="font-mono-num mt-1 text-xs text-[#9CA3AF]">
                    {today.editEventCount}/{user.goalMinEdits} edits · {today.qualifyingChars}/{user.goalMinChars} chars
                  </p>
                </div>

                <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
                    <span>WINDOW EDITS ({range.toUpperCase()})</span>
                    <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  </div>
                  <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                    {formatNumber(overview.totals.totalEdits)}
                  </div>
                  <p className="font-mono-num mt-1 text-xs text-[#9CA3AF]">
                    +{formatNumber(overview.totals.totalCharactersAdded)} / -
                    {formatNumber(overview.totals.totalCharactersDeleted)} chars
                  </p>
                </div>

                <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#9CA3AF]">
                    <span>FILES &amp; SAVES ({range.toUpperCase()})</span>
                    <Save className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  </div>
                  <div className="font-mono-num mt-2 text-3xl font-bold text-white">
                    {formatNumber(overview.totals.totalFilesModified)}
                  </div>
                  <p className="font-mono-num mt-1 text-xs text-[#9CA3AF]">
                    {formatNumber(overview.totals.totalSaves)} saves · {overview.totals.qualifyingDays} qualifying days
                  </p>
                </div>
              </div>

              {/* Focal Visual: 365-day Consistency Heatmap */}
              <section className="rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Coding Consistency Calendar</h2>
                    <p className="text-xs text-[#9CA3AF]">
                      Daily squares reflect qualifying coding activity in {user.timezone}.
                    </p>
                  </div>
                  <Link
                    href="/onboarding"
                    className="rounded-md border border-[#1F2937] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#161C24]"
                  >
                    Connect VS Code
                  </Link>
                </div>

                <Heatmap days={overview.days} endDate={today.localDate} goalMinEdits={user.goalMinEdits} />
              </section>

              {/* Today's Threshold Breakdown + Languages */}
              <div className="grid gap-6 lg:grid-cols-12">
                <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6 lg:col-span-5">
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
                        <span className="text-[#E5E7EB]">{m.label}</span>
                        <span className="font-mono-num text-[#9CA3AF]">
                          {m.current} / {m.target}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#161C24]">
                        <div
                          className={`h-full rounded-full ${m.pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${Math.max(2, m.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <p className="pt-1 text-xs text-[#9CA3AF]">
                    Navigation events today: <span className="font-mono-num text-[#E5E7EB]">{today.navigationEvents}</span> (context only; does not count toward goal).
                  </p>
                </section>

                <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6 lg:col-span-7">
                  <h2 className="text-base font-semibold text-white">Languages ({range.toUpperCase()})</h2>
                  <LanguageBars languages={overview.languages} />
                </section>
              </div>
            </>
          )
        )}
      </main>
    </div>
  );
}
