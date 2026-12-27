'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, Check, Flame, Heart, UserPlus, X } from 'lucide-react';
import Navbar from '../../components/Navbar';
import { api, getSessionToken } from '../../lib/api';

export default function FriendsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [friends, setFriends] = useState([]);
  const [feed, setFeed] = useState([]);
  const [handleInput, setHandleInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [me, fl, fd] = await Promise.all([
        api.getMe(),
        api.listFriends(),
        api.getFriendsFeed(30)
      ]);
      setUser(me);
      setFriends(fl);
      setFeed(fd);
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
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">Social Accountability</p>
            <h1 className="mt-1 text-2xl font-bold text-white">Friends &amp; Shared Streaks</h1>
            <p className="mt-1 text-sm text-[#9CA3AF]">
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
              className="rounded-lg border border-[#1F2937] bg-[#11161D] px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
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
          <section className="space-y-3 rounded-xl border border-amber-500/30 bg-[#11161D] p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
              Incoming Friend Requests ({incoming.length})
            </h2>
            <div className="space-y-2">
              {incoming.map((req) => (
                <div
                  key={req.friendshipId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1F2937] bg-[#0B0F14] px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{req.displayName}</div>
                    <div className="text-xs text-[#9CA3AF]">@{req.handle}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRespond(req.friendshipId, 'accept')}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespond(req.friendshipId, 'decline')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#1F2937] px-3 py-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white"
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
          {/* Accepted Friends & Friend Streaks */}
          <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6 lg:col-span-5">
            <h2 className="text-base font-semibold text-white">Your Friends ({accepted.length})</h2>
            {loading ? (
              <p className="text-sm text-[#9CA3AF]">Loading friends...</p>
            ) : accepted.length === 0 ? (
              <p className="text-sm text-[#9CA3AF]">
                No friends connected yet. Invite a coding partner by handle to unlock Friend Streaks.
              </p>
            ) : (
              <div className="space-y-3">
                {accepted.map((f) => (
                  <div
                    key={f.userId}
                    className="flex items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F14] p-3.5"
                  >
                    <div>
                      <Link href={`/u/${f.handle}`} className="text-sm font-semibold text-white hover:underline">
                        {f.displayName}
                      </Link>
                      <div className="text-xs text-[#9CA3AF]">@{f.handle}</div>
                      <div className="font-mono-num mt-1.5 text-xs text-[#9CA3AF]">
                        Today: <span className="text-[#E5E7EB]">{f.editsToday} edits</span> ·{' '}
                        <span className={f.goalMetToday ? 'text-emerald-400' : 'text-[#9CA3AF]'}>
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  Pending Sent ({outgoing.length})
                </h3>
                <ul className="mt-2 space-y-1 text-xs text-[#9CA3AF]">
                  {outgoing.map((o) => (
                    <li key={o.friendshipId}>@{o.handle} — awaiting response</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Milestone Feed */}
          <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6 lg:col-span-7">
            <h2 className="text-base font-semibold text-white">Friend Activity Feed</h2>
            {feed.length === 0 ? (
              <p className="text-sm text-[#9CA3AF]">
                Milestones appear here automatically when you or your friends complete daily coding goals.
              </p>
            ) : (
              <div className="space-y-3">
                {feed.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1F2937] bg-[#0B0F14] p-4"
                  >
                    <div className="space-y-1">
                      <div className="text-sm text-white">
                        <Link href={`/u/${item.handle}`} className="font-semibold hover:underline">
                          {item.displayName}
                        </Link>{' '}
                        <span className="text-[#9CA3AF]">
                          {item.milestoneType === 'GOAL_MET'
                            ? `completed their daily coding goal (${item.payload?.streak || 1}d streak)`
                            : `reached a ${item.payload?.streak || ''}-day coding streak milestone`}
                        </span>
                      </div>
                      <div className="text-xs text-[#9CA3AF]">
                        {new Date(item.occurredAt).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleReact(item.id, 'kudos')}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          item.myReaction === 'kudos'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-[#1F2937] text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono-num">Kudos ({item.kudosCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReact(item.id, 'nudge')}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          item.myReaction === 'nudge'
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : 'border-[#1F2937] text-[#9CA3AF] hover:text-white'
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
    </div>
  );
}
