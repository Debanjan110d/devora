'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Flame, Shield, Trophy } from 'lucide-react';
import Navbar from '../../components/Navbar';
import { api, getSessionToken } from '../../lib/api';

export default function LeaderboardsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [board, setBoard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getSessionToken()) {
      router.replace('/');
      return;
    }
    Promise.all([api.getMe(), api.getWeeklyLeaderboard()])
      .then(([me, rows]) => {
        setUser(me);
        setBoard(rows);
      })
      .catch((err) => {
        if (err.status === 401) {
          router.replace('/');
        } else {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  return (
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">Weekly Competition</p>
            <h1 className="mt-1 text-2xl font-bold text-white">Friends Weekly Leaderboard</h1>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Ranked by qualifying days met this week (Monday–Sunday), tie-broken by capped daily edits (max 200/day).
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#11161D] px-3 py-2 text-xs text-[#9CA3AF]">
            <Shield className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Anti-inflation daily cap active</span>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
        )}

        <section className="overflow-hidden rounded-xl border border-[#1F2937] bg-[#11161D]">
          {loading ? (
            <div className="p-6 text-sm text-[#9CA3AF]">Loading weekly standings...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#1F2937] bg-[#0E1319] text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Developer</th>
                    <th className="px-4 py-3 text-right">Qualifying Days</th>
                    <th className="px-4 py-3 text-right">Capped Edits</th>
                    <th className="px-4 py-3 text-right">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2937]">
                  {board.map((row) => (
                    <tr
                      key={row.userId}
                      className={row.isMe ? 'bg-amber-500/5' : 'hover:bg-[#161C24]/50'}
                    >
                      <td className="font-mono-num px-4 py-3 font-semibold text-white">
                        <span className="inline-flex items-center gap-1.5">
                          {row.rank === 1 && <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />}
                          #{row.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/u/${row.handle}`} className="font-medium text-white hover:underline">
                          {row.displayName}
                        </Link>
                        <span className="ml-2 text-xs text-[#9CA3AF]">@{row.handle}</span>
                        {row.isMe && (
                          <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-semibold text-emerald-400">
                        {row.qualifyingDays}d
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right text-[#E5E7EB]">
                        {row.cappedActivityScore}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right text-amber-300">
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
      </main>
    </div>
  );
}
