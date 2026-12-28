'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Flame, Lock } from 'lucide-react';
import LanguageBars from '../../../../components/LanguageBars';
import { api } from '../../../../lib/api';

export default function ProfilePage() {
  const params = useParams();
  const handle = params?.handle;
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!handle) return;
    api
      .getProfile(handle)
      .then(setProfile)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [handle]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-[#1E293B] bg-[#0D121A]" />
      ) : error ? (
        <div className="space-y-3 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-8 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#94A3B8]" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-white">Profile Unavailable</h1>
          <p className="text-sm text-[#94A3B8]">{error}</p>
          <Link
            href="/dashboard"
            className="inline-block rounded-lg border border-[#1E293B] px-4 py-2 text-sm text-white hover:bg-[#141C28]"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : (
        profile && (
          <>
            <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold text-white">{profile.displayName}</h1>
                <p className="text-sm text-[#94A3B8]">@{profile.handle}</p>
                {profile.bio && <p className="pt-1 text-sm text-[#CBD5E1]">{profile.bio}</p>}
              </div>

              <div className="flex gap-3">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-right">
                  <div className="text-[11px] uppercase tracking-wider text-amber-300">Streak</div>
                  <div className="font-mono-num flex items-center justify-end gap-1 text-xl font-bold text-white">
                    <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    {profile.currentStreak}d
                  </div>
                </div>
                <div className="rounded-xl border border-[#1E293B] bg-[#06090F] px-4 py-2 text-right">
                  <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">Best / Total</div>
                  <div className="font-mono-num text-xl font-bold text-white">
                    {profile.longestStreak}d / {profile.totalQualifyingDays}d
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
              <h2 className="text-base font-semibold text-white">Last 30 Days Consistency</h2>
              {profile.recentDays.length === 0 ? (
                <p className="text-sm text-[#94A3B8]">No recent activity synced.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {profile.recentDays.map((d) => (
                    <div
                      key={d.localDate}
                      title={`${d.localDate}: ${d.editEventCount} edits`}
                      className={`h-5 w-5 rounded border ${
                        d.goalMet
                          ? 'border-emerald-500 bg-emerald-500/75'
                          : 'border-[#1E293B] bg-[#141C28]'
                      }`}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
              <h2 className="text-base font-semibold text-white">Languages (30d)</h2>
              {profile.languages === null ? (
                <p className="text-sm text-[#94A3B8]">This developer chose not to share language breakdowns.</p>
              ) : (
                <LanguageBars languages={profile.languages} />
              )}
            </section>
          </>
        )
      )}
    </main>
  );
}
