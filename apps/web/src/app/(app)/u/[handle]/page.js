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
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {loading ? (
        <div className="dv-surface h-40 animate-pulse rounded-2xl" />
      ) : error ? (
        <div className="dv-surface space-y-3 rounded-2xl p-8 text-center">
          <Lock className="mx-auto h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Profile Unavailable</h1>
          <p className="text-sm text-[var(--text-muted)]">{error}</p>
          <Link
            href="/dashboard"
            className="dv-btn-secondary inline-block rounded-lg px-4 py-2 text-sm font-medium"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : (
        profile && (
          <>
            <section className="dv-surface flex flex-wrap items-start justify-between gap-4 rounded-2xl p-6">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold text-[var(--text-primary)]">{profile.displayName}</h1>
                <p className="text-sm text-[var(--text-muted)]">@{profile.handle}</p>
                {profile.bio && <p className="pt-1 text-sm text-[var(--text-secondary)]">{profile.bio}</p>}
              </div>

              <div className="flex gap-3">
                <div
                  style={{
                    backgroundColor: 'var(--amber-bg)',
                    borderColor: 'var(--amber-border)'
                  }}
                  className="rounded-xl border px-4 py-2 text-right"
                >
                  <div className="text-[11px] uppercase tracking-wider text-[var(--amber-text)]">Streak</div>
                  <div className="font-mono-num flex items-center justify-end gap-1 text-xl font-bold text-[var(--text-primary)]">
                    <Flame className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
                    {profile.currentStreak}d
                  </div>
                </div>
                <div className="dv-well rounded-xl px-4 py-2 text-right">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Best / Total</div>
                  <div className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                    {profile.longestStreak}d / {profile.totalQualifyingDays}d
                  </div>
                </div>
              </div>
            </section>

            <section className="dv-surface space-y-4 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Last 30 Days Consistency</h2>
              {profile.recentDays.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No recent activity synced.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {profile.recentDays.map((d) => (
                    <div
                      key={d.localDate}
                      title={`${d.localDate}: ${d.editEventCount} edits`}
                      style={{
                        backgroundColor: d.goalMet ? 'var(--heatmap-3)' : 'var(--heatmap-0)',
                        borderColor: d.goalMet ? 'var(--heatmap-3-border)' : 'var(--heatmap-0-border)'
                      }}
                      className="h-5 w-5 rounded border"
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="dv-surface space-y-4 rounded-2xl p-6">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Languages (30d)</h2>
              {profile.languages === null ? (
                <p className="text-sm text-[var(--text-muted)]">
                  This developer chose not to share language breakdowns.
                </p>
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
