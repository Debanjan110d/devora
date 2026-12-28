'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { Download, KeyRound, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { api } from '../../../lib/api';

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser, signOut } = useAuth();
  const [tokens, setTokens] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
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

  // MFA state
  const [mfaSetup, setMfaSetup] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [disableInput, setDisableInput] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const [me, toks, logs] = await Promise.all([
        api.getMe(),
        api.listTokens(),
        api.getMyAuditLogs(15)
      ]);
      setUser(me);
      setTokens(toks);
      setAuditLogs(logs);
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
      setError(err.message);
    }
  }, [setUser]);

  useEffect(() => {
    if (user) {
      load();
    }
  }, [user?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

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

  async function handleStartMfa() {
    setError('');
    setMessage('');
    try {
      const setup = await api.mfaSetup();
      setMfaSetup(setup);
      const dataUrl = await QRCode.toDataURL(setup.otpauthUri, { margin: 1, width: 168 });
      setQrDataUrl(dataUrl);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVerifyMfa(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.mfaVerifySetup(mfaCode.trim());
      setRecoveryCodes(res.recoveryCodes || []);
      setMfaSetup(null);
      setMfaCode('');
      setMessage('Two-factor authentication is now enabled. Save your recovery codes safely.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDisableMfa(e) {
    e.preventDefault();
    setError('');
    try {
      const val = disableInput.trim();
      const isCode = /^\d{6}$/.test(val);
      await api.mfaDisable(isCode ? { code: val } : { password: val });
      setDisableInput('');
      setRecoveryCodes([]);
      setMessage('Two-factor authentication disabled.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.changePassword({
        currentPassword: user?.hasPassword ? currentPassword : undefined,
        newPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated using Argon2id hashing and session rotated.');
      await load();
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
      a.download = `devora-export-${user?.handle || 'me'}.json`;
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
      await signOut();
      router.replace('/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">Account &amp; Security</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          Preferences, MFA &amp; IDE Tokens
        </h1>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {message}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <h2 className="text-base font-semibold text-white">Profile &amp; Activity Thresholds</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Display Name</label>
            <input
              type="text"
              required
              maxLength={64}
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">
              Timezone (7-day change cooldown)
            </label>
            <input
              type="text"
              required
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Bio</label>
          <input
            type="text"
            maxLength={280}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Min Edits / Day</label>
            <input
              type="number"
              min={5}
              max={5000}
              value={form.goalMinEdits}
              onChange={(e) => setForm({ ...form, goalMinEdits: e.target.value })}
              className="font-mono-num w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Min Qualifying Chars / Day</label>
            <input
              type="number"
              min={10}
              max={50000}
              value={form.goalMinChars}
              onChange={(e) => setForm({ ...form, goalMinChars: e.target.value })}
              className="font-mono-num w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Min Modified Files / Day</label>
            <input
              type="number"
              min={1}
              max={100}
              value={form.goalMinFiles}
              onChange={(e) => setForm({ ...form, goalMinFiles: e.target.value })}
              className="font-mono-num w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#94A3B8]">Profile Visibility</label>
            <select
              value={form.privacyVisibility}
              onChange={(e) => setForm({ ...form, privacyVisibility: e.target.value })}
              className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            >
              <option value="friends">Friends Only (Recommended)</option>
              <option value="public">Public</option>
              <option value="private">Private (Only Me)</option>
            </select>
          </div>
          <label className="flex items-center gap-2.5 pt-5 text-sm text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={form.shareLanguages}
              onChange={(e) => setForm({ ...form, shareLanguages: e.target.checked })}
              className="h-4 w-4 rounded border-[#1E293B]"
            />
            <span>Share programming language breakdown on profile</span>
          </label>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
        >
          Save Settings
        </button>
      </form>

      {/* Multi-Factor Authentication (TOTP) */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">Two-Factor Authentication (TOTP MFA)</h2>
          </div>
          <span
            className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
              user?.mfaEnabled
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/10 text-amber-300'
            }`}
          >
            {user?.mfaEnabled ? 'Enabled' : 'Not Enabled'}
          </span>
        </div>

        {!user?.mfaEnabled && !mfaSetup && (
          <div className="space-y-3">
            <p className="text-xs text-[#94A3B8]">
              Protect your account with an authenticator app (Google Authenticator, 1Password, Authy). Secrets are
              encrypted at rest with AES-256-GCM.
            </p>
            <button
              type="button"
              onClick={handleStartMfa}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Set Up Authenticator MFA
            </button>
          </div>
        )}

        {mfaSetup && (
          <form onSubmit={handleVerifyMfa} className="space-y-4 rounded-xl border border-[#1E293B] bg-[#06090F] p-4">
            <div className="flex flex-wrap items-center gap-6">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Scan this QR code in your authenticator app"
                  width={168}
                  height={168}
                  className="rounded-lg bg-white p-2"
                />
              )}
              <div className="space-y-2 text-xs">
                <p className="font-semibold text-white">Scan QR code or enter manual key:</p>
                <code className="font-mono-num block rounded bg-[#0D121A] px-2.5 py-1.5 text-amber-300">
                  {mfaSetup.secretBase32}
                </code>
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    required
                    placeholder="6-digit code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    className="font-mono-num w-36 rounded-lg border border-[#1E293B] bg-[#0D121A] px-3 py-1.5 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Verify &amp; Enable
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {recoveryCodes.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
            <div className="font-semibold text-amber-200">
              Single-Use Recovery Codes (Save these now—shown once only):
            </div>
            <div className="font-mono-num grid grid-cols-2 gap-2 sm:grid-cols-4">
              {recoveryCodes.map((c) => (
                <div key={c} className="rounded bg-[#06090F] px-2.5 py-1 text-center text-white">
                  {c}
                </div>
              ))}
            </div>
          </div>
        )}

        {user?.mfaEnabled && (
          <form onSubmit={handleDisableMfa} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="password"
              required
              placeholder="Current password or 6-digit code"
              value={disableInput}
              onChange={(e) => setDisableInput(e.target.value)}
              className="w-64 rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-1.5 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10"
            >
              Disable MFA
            </button>
          </form>
        )}
      </section>

      {/* Password (Argon2id) */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">
            {user?.hasPassword ? 'Change Password' : 'Set Account Password'}
          </h2>
        </div>
        <form onSubmit={handleChangePassword} className="flex flex-wrap items-end gap-3">
          {user?.hasPassword && (
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-[#94A3B8]">New Password (10+ chars)</label>
            <input
              type="password"
              required
              minLength={10}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-[#1E293B] bg-[#141C28] px-4 py-2 text-xs font-semibold text-white hover:border-[#334155]"
          >
            Update Password
          </button>
        </form>
      </section>

      {/* IDE API Tokens */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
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
            className="rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white"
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
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#06090F] px-4 py-2.5 text-sm"
            >
              <div>
                <span className="font-medium text-white">{t.name}</span>{' '}
                <span className="text-xs text-[#94A3B8]">({t.editor})</span>
                {t.revokedAt && <span className="ml-2 text-xs text-red-400">Revoked</span>}
              </div>
              {!t.revokedAt && (
                <button
                  type="button"
                  onClick={() => handleRevoke(t.id)}
                  className="rounded-lg border border-[#1E293B] px-2.5 py-1 text-xs text-[#94A3B8] hover:border-red-500/40 hover:text-red-300"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Security Audit Log */}
      <section className="space-y-3 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Recent Security Activity</h2>
          <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#94A3B8]">
            Role: {user?.role || 'member'}
          </span>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">No audit entries recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#1E293B] rounded-xl border border-[#1E293B] bg-[#06090F]">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div>
                  <span className="font-mono-num font-semibold text-sky-300">{log.eventType}</span>
                  {log.actorIp && <span className="ml-2 text-[#94A3B8]">from {log.actorIp}</span>}
                </div>
                <span className="font-mono-num text-[#94A3B8]">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Data Sovereignty */}
      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <h2 className="text-base font-semibold text-white">Data Export &amp; Account Deletion</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#06090F] px-4 py-2 text-sm font-medium text-white hover:border-[#334155]"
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
                className="rounded-lg border border-[#1E293B] px-3 py-2 text-sm text-[#94A3B8]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
