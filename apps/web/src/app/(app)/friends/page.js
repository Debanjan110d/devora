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
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">Social Accountability</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Friends &amp; Shared Streaks</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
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
            className="rounded-lg border border-[#1E293B] bg-[#0D121A] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}

      {incoming.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-[#0D121A] p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
            Incoming Friend Requests ({incoming.length})
          </h2>
          <div className="space-y-2">
            {incoming.map((req) => (
              <div
                key={req.friendshipId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#06090F] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{req.displayName}</div>
                  <div className="text-xs text-[#94A3B8]">@{req.handle}</div>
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
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white"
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
        <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-white">Your Friends ({accepted.length})</h2>
          {loading ? (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl border border-[#1E293B] bg-[#06090F]" />
              ))}
            </div>
          ) : accepted.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              No friends connected yet. Invite a coding partner by handle to unlock Friend Streaks.
            </p>
          ) : (
            <div className="space-y-3">
              {accepted.map((f) => (
                <div
                  key={f.userId}
                  className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#06090F] p-3.5"
                >
                  <div>
                    <Link href={`/u/${f.handle}`} className="text-sm font-semibold text-white hover:underline">
                      {f.displayName}
                    </Link>
                    <div className="text-xs text-[#94A3B8]">@{f.handle}</div>
                    <div className="font-mono-num mt-1.5 text-xs text-[#94A3B8]">
                      Today: <span className="text-[#F1F5F9]">{f.editsToday} edits</span> ·{' '}
                      <span className={f.goalMetToday ? 'text-emerald-400' : 'text-[#94A3B8]'}>
                        {f.goalMetToday ? 'Goal met' : 'In progress'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-300">
                      <Flame className="h-3 w-3" aria-hidden="true" />
                      {f.currentStreak}d
                    </div>
                    {f.friendStreak > 0 && (
                      <div className="font-mono-num mt-1 text-[11px] text-emerald-400">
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
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                Pending Sent ({outgoing.length})
              </h3>
              <ul className="mt-2 space-y-1 text-xs text-[#94A3B8]">
                {outgoing.map((o) => (
                  <li key={o.friendshipId}>@{o.handle} — awaiting response</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-white">Friend Activity Feed</h2>
          {feed.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              Milestones appear here automatically when you or your friends complete daily coding goals.
            </p>
          ) : (
            <div className="space-y-3">
              {feed.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#06090F] p-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm text-white">
                      <Link href={`/u/${item.handle}`} className="font-semibold hover:underline">
                        {item.displayName}
                      </Link>{' '}
                      <span className="text-[#94A3B8]">
                        {item.milestoneType === 'GOAL_MET'
                          ? `completed their daily coding goal (${item.payload?.streak || 1}d streak)`
                          : `reached a ${item.payload?.streak || ''}-day coding streak milestone`}
                      </span>
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      {new Date(item.occurredAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReact(item.id, 'kudos')}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.myReaction === 'kudos'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-[#1E293B] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-num">Kudos ({item.kudosCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReact(item.id, 'nudge')}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        item.myReaction === 'nudge'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-[#1E293B] text-[#94A3B8] hover:text-white'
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
