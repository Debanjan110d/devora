'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Plus, Swords } from 'lucide-react';
import Navbar from '../../components/Navbar';
import { api, getSessionToken } from '../../lib/api';

export default function QuestsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [quests, setQuests] = useState([]);
  const [title, setTitle] = useState('');
  const [goalType, setGoalType] = useState('qualifying_days');
  const [targetValue, setTargetValue] = useState(5);
  const [languageFilter, setLanguageFilter] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [me, qs] = await Promise.all([api.getMe(), api.listQuests()]);
      setUser(me);
      setQuests(qs);
    } catch (err) {
      if (err.status === 401) {
        router.replace('/');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!getSessionToken()) {
      router.replace('/');
      return;
    }
    loadAll();
  }, [loadAll, router]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await api.createQuest({
        title: title.trim(),
        goalType,
        targetValue: Number(targetValue),
        languageFilter: languageFilter.trim() || null,
        durationDays: 7
      });
      setTitle('');
      setLanguageFilter('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleJoin(id) {
    setError('');
    try {
      await api.joinQuest(id);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">Co-Op Challenges</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Friend Quests &amp; Group Competitions</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Team up with friends on shared 7-day coding goals. Progress updates automatically as teammates sync activity.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreate}
            className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6 lg:col-span-4"
          >
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Start a 7-Day Quest</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Quest Title</label>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="e.g. Python Consistency Week"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Goal Type</label>
                <select
                  value={goalType}
                  onChange={(e) => setGoalType(e.target.value)}
                  className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
                >
                  <option value="qualifying_days">Qualifying Days</option>
                  <option value="edits">Meaningful Edits</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Group Target</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  className="font-mono-num w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            {goalType === 'edits' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                  Optional Language Filter (e.g. rust, python)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="All languages"
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Friend Quest</span>
            </button>
          </form>

          <section className="space-y-4 lg:col-span-8">
            {loading ? (
              <div className="h-40 animate-pulse rounded-xl border border-[#1F2937] bg-[#11161D]" />
            ) : quests.length === 0 ? (
              <div className="rounded-xl border border-[#1F2937] bg-[#11161D] p-6 text-sm text-[#9CA3AF]">
                No quests yet. Create one and invite friends to collaborate toward a weekly milestone.
              </div>
            ) : (
              quests.map((q) => {
                const pct = Math.min(100, Math.round((q.totalProgress / Math.max(1, q.targetValue)) * 100));
                return (
                  <div key={q.id} className="space-y-3 rounded-xl border border-[#1F2937] bg-[#11161D] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-white">{q.title}</h3>
                          {q.completed && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Completed
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#9CA3AF]">
                          {q.startsOn} to {q.endsOn} · Target: {q.targetValue}{' '}
                          {q.goalType === 'qualifying_days' ? 'qualifying days' : 'edits'}
                          {q.languageFilter ? ` (${q.languageFilter})` : ''}
                        </p>
                      </div>

                      {!q.joined && (
                        <button
                          type="button"
                          onClick={() => handleJoin(q.id)}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                        >
                          Join Quest
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#9CA3AF]">Group Progress</span>
                        <span className="font-mono-num text-[#E5E7EB]">
                          {q.totalProgress} / {q.targetValue} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#161C24]">
                        <div
                          className={`h-full rounded-full ${q.completed ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${Math.max(3, pct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {q.participants.map((p) => (
                        <span
                          key={p.userId}
                          className="font-mono-num rounded-md border border-[#1F2937] bg-[#0B0F14] px-2.5 py-1 text-xs text-[#E5E7EB]"
                        >
                          @{p.handle}: {p.contribution}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
