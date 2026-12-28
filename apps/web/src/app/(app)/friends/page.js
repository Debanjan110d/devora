'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, Flame, Heart, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { api } from '../../../lib/api';

export default function FriendsPage() {
  const { user } = useAuth();
  const [friends, setFriends] = useState([]);
  const [feed, setFeed] = useState([]);
  const [handleInput, setHandleInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [fl, fd] = await Promise.all([api.listFriends(), api.getFriendsFeed(30)]);
      setFriends(fl);
      setFeed(fd);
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

  async function handleSendRequest(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await api.sendFriendRequest(handleInput.trim());
      setStatusMsg(`Friend request sent to @${handleInput.trim()}.`);
      setHandleInput('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRespond(friendshipId, action) {
    setError('');
    try {
      await api.respondFriendRequest(friendshipId, action);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleReact(milestoneId, reactionType) {
    setError('');
    try {
      await api.reactToMilestone(milestoneId, reactionType);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  const incoming = friends.filter((f) => f.status === 'pending' && f.direction === 'incoming');
  const outgoing = friends.filter((f) => f.status === 'pending' && f.direction === 'outgoing');
  const accepted = friends.filter((f) => f.status === 'accepted');

  return (
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
            Social Accountability
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Friends &amp; Shared Streaks
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Only daily consistency and streaks are shared—file names and project hashes are never exposed.
          </p>
        </div>

        <form onSubmit={handleSendRequest} className="flex items-center gap-2">
          <input
            type="text"
            required
            placeholder="Add friend by handle..."
            value={handleInput}
            onChange={(e) => setHandleInput(e.target.value)}
            className="dv-input rounded-lg px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="dv-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>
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
      {statusMsg && (
        <div
          style={{
            backgroundColor: 'var(--emerald-bg)',
            borderColor: 'var(--emerald-border)',
            color: 'var(--emerald-text)'
          }}
          className="rounded-xl border p-3 text-sm"
        >
          {statusMsg}
        </div>
      )}

      {incoming.length > 0 && (
        <section
          style={{ borderColor: 'var(--amber-border)' }}
          className="dv-surface space-y-3 rounded-2xl p-5"
        >
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--amber-text)]">
            Incoming Friend Requests ({incoming.length})
          </h2>
          <div className="space-y-2">
            {incoming.map((req) => (
              <div
                key={req.friendshipId}
                className="dv-well flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">{req.displayName}</div>
                  <div className="text-xs text-[var(--text-muted)]">@{req.handle}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespond(req.friendshipId, 'accept')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Accept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespond(req.friendshipId, 'decline')}
                    className="dv-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Your Friends ({accepted.length})</h2>
          {loading ? (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div key={i} className="dv-well h-16 animate-pulse rounded-xl" />
              ))}
            </div>
          ) : accepted.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              No friends connected yet. Invite a coding partner by handle to unlock Friend Streaks.
            </p>
          ) : (
            <div className="space-y-3">
              {accepted.map((f) => (
                <div
                  key={f.userId}
                  className="dv-well flex items-center justify-between rounded-xl p-3.5"
                >
                  <div>
                    <Link
                      href={`/u/${f.handle}`}
                      className="text-sm font-semibold text-[var(--text-primary)] hover:underline"
                    >
                      {f.displayName}
                    </Link>
                    <div className="text-xs text-[var(--text-muted)]">@{f.handle}</div>
                    <div className="font-mono-num mt-1.5 text-xs text-[var(--text-muted)]">
                      Today: <span className="text-[var(--text-primary)]">{f.editsToday} edits</span> ·{' '}
                      <span className={f.goalMetToday ? 'text-[var(--emerald-text)]' : 'text-[var(--text-muted)]'}>
                        {f.goalMetToday ? 'Goal met' : 'In progress'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      style={{
                        backgroundColor: 'var(--amber-bg)',
                        borderColor: 'var(--amber-border)',
                        color: 'var(--amber-text)'
                      }}
                      className="font-mono-num inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold"
                    >
                      <Flame className="h-3 w-3" aria-hidden="true" />
                      {f.currentStreak}d
                    </div>
                    {f.friendStreak > 0 && (
                      <div className="font-mono-num mt-1 text-[11px] text-[var(--emerald-text)]">
                        Friend Streak: {f.friendStreak}d
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {outgoing.length > 0 && (
            <div className="pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Pending Sent ({outgoing.length})
              </h3>
              <ul className="mt-2 space-y-1 text-xs text-[var(--text-muted)]">
                {outgoing.map((o) => (
                  <li key={o.friendshipId}>@{o.handle} — awaiting response</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Friend Activity Feed</h2>
          {feed.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Milestones appear here automatically when you or your friends complete daily coding goals.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.map((item) => (
                <div
                  key={item.id}
                  className="dv-well flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm text-[var(--text-primary)]">
                      <Link href={`/u/${item.handle}`} className="font-semibold hover:underline">
                        {item.displayName}
                      </Link>{' '}
                      <span className="text-[var(--text-muted)]">
                        {item.milestoneType === 'GOAL_MET'
                          ? `completed their daily coding goal (${item.payload?.streak || 1}d streak)`
                          : `reached a ${item.payload?.streak || ''}-day coding streak milestone`}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {new Date(item.occurredAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReact(item.id, 'kudos')}
                      style={
                        item.myReaction === 'kudos'
                          ? {
                              backgroundColor: 'var(--emerald-bg)',
                              borderColor: 'var(--emerald-border)',
                              color: 'var(--emerald-text)'
                            }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.myReaction === 'kudos'
                          ? ''
                          : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-num">Kudos ({item.kudosCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReact(item.id, 'nudge')}
                      style={
                        item.myReaction === 'nudge'
                          ? {
                              backgroundColor: 'var(--amber-bg)',
                              borderColor: 'var(--amber-border)',
                              color: 'var(--amber-text)'
                            }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.myReaction === 'nudge'
                          ? ''
                          : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-num">Nudge ({item.nudgeCount})</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
