'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Swords } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { api } from '../../../lib/api';

export default function QuestsPage() {
  const { user } = useAuth();
  const [quests, setQuests] = useState([]);
  const [title, setTitle] = useState('');
  const [goalType, setGoalType] = useState('qualifying_days');
  const [targetValue, setTargetValue] = useState(5);
  const [languageFilter, setLanguageFilter] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const qs = await api.listQuests();
      setQuests(qs);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAll();
    }
  }, [user, loadAll]);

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
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
          Co-Op Challenges
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Friend Quests &amp; Group Competitions
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Team up with friends on shared 7-day coding goals. Progress updates automatically as teammates sync activity.
        </p>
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

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleCreate} className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-4">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Start a 7-Day Quest</h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Quest Title</label>
            <input
              type="text"
              required
              maxLength={100}
              placeholder="e.g. Python Consistency Week"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="dv-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Goal Type</label>
              <select
                value={goalType}
                onChange={(e) => setGoalType(e.target.value)}
                className="dv-input w-full rounded-lg px-3 py-2 text-sm"
              >
                <option value="qualifying_days">Qualifying Days</option>
                <option value="edits">Meaningful Edits</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Group Target</label>
              <input
                type="number"
                min={1}
                max={100000}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="dv-input font-mono-num w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          {goalType === 'edits' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Optional Language Filter (e.g. rust, python)
              </label>
              <input
                type="text"
                maxLength={40}
                placeholder="All languages"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                className="dv-input w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            className="dv-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Friend Quest</span>
          </button>
        </form>

        <section className="space-y-4 lg:col-span-8">
          {loading ? (
            <div className="dv-surface h-40 animate-pulse rounded-2xl" />
          ) : quests.length === 0 ? (
            <div className="dv-surface rounded-2xl p-6 text-sm text-[var(--text-muted)]">
              No quests yet. Create one and invite friends to collaborate toward a weekly milestone.
            </div>
          ) : (
            quests.map((q) => {
              const pct = Math.min(100, Math.round((q.totalProgress / Math.max(1, q.targetValue)) * 100));
              return (
                <div key={q.id} className="dv-surface space-y-3 rounded-2xl p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">{q.title}</h3>
                        {q.completed && (
                          <span
                            style={{
                              backgroundColor: 'var(--emerald-bg)',
                              color: 'var(--emerald-text)'
                            }}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Completed
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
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
                      <span className="text-[var(--text-muted)]">Group Progress</span>
                      <span className="font-mono-num text-[var(--text-primary)]">
                        {q.totalProgress} / {q.targetValue} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className={`h-full rounded-full ${
                          q.completed
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                            : 'bg-gradient-to-r from-amber-500 to-orange-400'
                        }`}
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {q.participants.map((p) => (
                      <span
                        key={p.userId}
                        className="dv-well font-mono-num rounded-md px-2.5 py-1 text-xs text-[var(--text-secondary)]"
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
  );
}
