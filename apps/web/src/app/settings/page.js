'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, KeyRound, Trash2 } from 'lucide-react';
import Navbar from '../../components/Navbar';
import { api, getSessionToken, setSessionToken } from '../../lib/api';

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [tokens, setTokens] = useState([]);
  const [form, setForm] = useState({
    displayName: '',
    bio: '',
    timezone: 'UTC',
    goalMinEdits: 30,
    goalMinChars: 250,
    goalMinFiles: 1,
    privacyVisibility: 'friends',
    shareLanguages: true
  });
  const [newTokenName, setNewTokenName] = useState('VS Code');
  const [createdToken, setCreatedToken] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const [me, toks] = await Promise.all([api.getMe(), api.listTokens()]);
      setUser(me);
      setTokens(toks);
      setForm({
        displayName: me.displayName,
        bio: me.bio || '',
        timezone: me.timezone,
        goalMinEdits: me.goalMinEdits,
        goalMinChars: me.goalMinChars,
        goalMinFiles: me.goalMinFiles,
        privacyVisibility: me.privacyVisibility,
        shareLanguages: me.shareLanguages
      });
    } catch (err) {
      if (err.status === 401) {
        router.replace('/');
      } else {
        setError(err.message);
      }
    }
  }, [router]);

  useEffect(() => {
    if (!getSessionToken()) {
      router.replace('/');
      return;
    }
    load();
  }, [load, router]);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const updated = await api.updateMe({
        displayName: form.displayName,
        bio: form.bio,
        timezone: form.timezone,
        goalMinEdits: Number(form.goalMinEdits),
        goalMinChars: Number(form.goalMinChars),
        goalMinFiles: Number(form.goalMinFiles),
        privacyVisibility: form.privacyVisibility,
        shareLanguages: Boolean(form.shareLanguages)
      });
      setUser(updated);
      setMessage('Settings saved.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateToken(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.createToken(newTokenName.trim() || 'VS Code', 'vscode');
      setCreatedToken(res.token);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRevoke(id) {
    setError('');
    try {
      await api.revokeToken(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleExport() {
    setError('');
    try {
      const data = await api.exportMe();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `duopulse-export-${user?.handle || 'me'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAccount() {
    setError('');
    try {
      await api.deleteMe();
      setSessionToken(null);
      router.replace('/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#9CA3AF]">Preferences</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Account, Privacy &amp; IDE Tokens</h1>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
        )}
        {message && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
            {message}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5 rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
          <h2 className="text-base font-semibold text-white">Profile &amp; Activity Thresholds</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Display Name</label>
              <input
                type="text"
                required
                maxLength={64}
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">
                Timezone (7-day change cooldown)
              </label>
              <input
                type="text"
                required
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Bio</label>
            <input
              type="text"
              maxLength={280}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Min Edits / Day</label>
              <input
                type="number"
                min={5}
                max={5000}
                value={form.goalMinEdits}
                onChange={(e) => setForm({ ...form, goalMinEdits: e.target.value })}
                className="font-mono-num w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Min Qualifying Chars / Day</label>
              <input
                type="number"
                min={10}
                max={50000}
                value={form.goalMinChars}
                onChange={(e) => setForm({ ...form, goalMinChars: e.target.value })}
                className="font-mono-num w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Min Modified Files / Day</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.goalMinFiles}
                onChange={(e) => setForm({ ...form, goalMinFiles: e.target.value })}
                className="font-mono-num w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#9CA3AF]">Profile Visibility</label>
              <select
                value={form.privacyVisibility}
                onChange={(e) => setForm({ ...form, privacyVisibility: e.target.value })}
                className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
              >
                <option value="friends">Friends Only (Recommended)</option>
                <option value="public">Public</option>
                <option value="private">Private (Only Me)</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 pt-5 text-sm text-[#E5E7EB]">
              <input
                type="checkbox"
                checked={form.shareLanguages}
                onChange={(e) => setForm({ ...form, shareLanguages: e.target.checked })}
                className="h-4 w-4 rounded border-[#1F2937]"
              />
              <span>Share programming language breakdown on profile</span>
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Save Settings
          </button>
        </form>

        {/* IDE API Tokens */}
        <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">Connected IDE Tokens</h2>
          </div>

          <form onSubmit={handleCreateToken} className="flex flex-wrap gap-2">
            <input
              type="text"
              maxLength={64}
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
              placeholder="Device label (e.g. Work Laptop)"
              className="rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              Generate IDE Token
            </button>
          </form>

          {createdToken && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              Copy this token now (it will not be shown again):{' '}
              <code className="font-mono break-all text-white">{createdToken}</code>
            </div>
          )}

          <div className="space-y-2">
            {tokens.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F14] px-4 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-white">{t.name}</span>{' '}
                  <span className="text-xs text-[#9CA3AF]">({t.editor})</span>
                  {t.revokedAt && <span className="ml-2 text-xs text-red-400">Revoked</span>}
                </div>
                {!t.revokedAt && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(t.id)}
                    className="rounded border border-[#1F2937] px-2.5 py-1 text-xs text-[#9CA3AF] hover:border-red-500/40 hover:text-red-300"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Data Sovereignty */}
        <section className="space-y-4 rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
          <h2 className="text-base font-semibold text-white">Data Export &amp; Account Deletion</h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F14] px-4 py-2 text-sm font-medium text-white hover:border-gray-600"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export My Data (JSON)</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 px-4 py-2 text-sm font-medium text-red-300 hover:bg-red-500/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete Account</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
                >
                  Confirm Permanent Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-[#1F2937] px-3 py-2 text-sm text-[#9CA3AF]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
