'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Flame, Shield, Trophy } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { api } from '../../../lib/api';

export default function LeaderboardsPage() {
  const { user } = useAuth();
  const [board, setBoard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    api
      .getWeeklyLeaderboard()
      .then(setBoard)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
            Weekly Competition
          </p>
          <h1
            style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
            className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          >
            Friends Weekly Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Ranked by qualifying days met this week (Monday–Sunday), tie-broken by capped daily edits (max 200/day).
          </p>
        </div>
        <div className="dv-surface inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--text-muted)]">
          <Shield className="h-4 w-4 text-[var(--accent-goal)]" aria-hidden="true" />
          <span>Anti-inflation daily cap active</span>
        </div>
      </div>

      {error && (
        <div
          style={{
            backgroundColor: 'var(--error-bg)',
            borderColor: 'var(--error-border)',
            color: 'var(--error-text)'
          }}
          className="rounded-xl border p-3 text-sm"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        <section className="dv-surface overflow-hidden rounded-2xl xl:col-span-8">
          {loading ? (
            <div className="p-6 text-sm text-[var(--text-muted)]">Loading weekly standings...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-well)] text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3.5">Rank</th>
                    <th className="px-4 py-3.5">Developer</th>
                    <th className="px-4 py-3.5 text-right">Qualifying Days</th>
                    <th className="px-4 py-3.5 text-right">Capped Edits</th>
                    <th className="px-4 py-3.5 text-right">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {board.map((row) => (
                    <tr
                      key={row.userId}
                      style={row.isMe ? { backgroundColor: 'var(--sky-bg)' } : undefined}
                      className={row.isMe ? '' : 'hover:bg-[var(--bg-elevated)]/60'}
                    >
                      <td className="font-mono-num px-4 py-3.5 font-semibold text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          {row.rank === 1 && <Trophy className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />}
                          #{row.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/u/${row.handle}`}
                          className="font-semibold text-[var(--text-primary)] hover:underline"
                        >
                          {row.displayName}
                        </Link>
                        <span className="ml-2 text-xs text-[var(--text-muted)]">@{row.handle}</span>
                        {row.isMe && (
                          <span
                            style={{ backgroundColor: 'var(--emerald-bg)', color: 'var(--emerald-text)' }}
                            className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          >
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-right font-bold text-[var(--emerald-text)]">
                        {row.qualifyingDays}d
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-right text-[var(--text-secondary)]">
                        {row.cappedActivityScore}
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-right text-[var(--amber-text)]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                          {row.currentStreak}d
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="space-y-4 xl:col-span-4">
          <div className="dv-surface space-y-3 rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">Fair Play Rules</h2>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Devora ranks developers on <strong className="text-[var(--text-primary)]">daily consistency</strong>—not
              marathon paste sessions or idle open editors.
            </p>
            <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
              <li className="dv-well rounded-lg px-3 py-2">1. Qualifying days met (Mon–Sun) come first.</li>
              <li className="dv-well rounded-lg px-3 py-2">2. Ties use daily capped meaningful edits (max 200/day).</li>
              <li className="dv-well rounded-lg px-3 py-2">3. Bulk paste spikes (&gt;200 chars/event) are capped locally.</li>
            </ul>
            <div className="flex gap-2 pt-2">
              <Link href="/friends" className="dv-btn-secondary flex-1 rounded-lg py-2 text-center text-xs font-semibold">
                Add Friends
              </Link>
              <Link href="/quests" className="dv-btn-primary flex-1 rounded-lg py-2 text-center text-xs font-semibold">
                Start Quest
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
