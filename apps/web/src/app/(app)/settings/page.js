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

  const [mfaSetup, setMfaSetup] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [disableInput, setDisableInput] = useState('');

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
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">
          Account &amp; Security
        </p>
        <h1
          style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
          className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
        >
          Preferences, MFA &amp; IDE Tokens
        </h1>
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
      {message && (
        <div
          style={{
            backgroundColor: 'var(--emerald-bg)',
            borderColor: 'var(--emerald-border)',
            color: 'var(--emerald-text)'
          }}
          className="rounded-xl border p-3 text-sm"
        >
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Profile + Audit + Data */}
        <div className="space-y-6 lg:col-span-7">
          <form onSubmit={handleSave} className="dv-surface space-y-5 rounded-2xl p-6">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Profile &amp; Activity Thresholds</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Display Name</label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  className="dv-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Timezone (7-day change cooldown)
                </label>
                <input
                  type="text"
                  required
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="dv-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Bio</label>
              <input
                type="text"
                maxLength={280}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="dv-input w-full rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Min Edits / Day</label>
                <input
                  type="number"
                  min={5}
                  max={5000}
                  value={form.goalMinEdits}
                  onChange={(e) => setForm({ ...form, goalMinEdits: e.target.value })}
                  className="dv-input font-mono-num w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Min Qualifying Chars / Day
                </label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  value={form.goalMinChars}
                  onChange={(e) => setForm({ ...form, goalMinChars: e.target.value })}
                  className="dv-input font-mono-num w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                  Min Modified Files / Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.goalMinFiles}
                  onChange={(e) => setForm({ ...form, goalMinFiles: e.target.value })}
                  className="dv-input font-mono-num w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Profile Visibility</label>
                <select
                  value={form.privacyVisibility}
                  onChange={(e) => setForm({ ...form, privacyVisibility: e.target.value })}
                  className="dv-input w-full rounded-lg px-3 py-2 text-sm"
                >
                  <option value="friends">Friends Only (Recommended)</option>
                  <option value="public">Public</option>
                  <option value="private">Private (Only Me)</option>
                </select>
              </div>
              <label className="flex items-center gap-2.5 pt-5 text-sm text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.shareLanguages}
                  onChange={(e) => setForm({ ...form, shareLanguages: e.target.checked })}
                  className="h-4 w-4 rounded border-[var(--border-subtle)]"
                />
                <span>Share programming language breakdown on profile</span>
              </label>
            </div>

            <button
              type="submit"
              className="dv-btn-primary rounded-lg px-4 py-2 text-sm font-semibold"
            >
              Save Settings
            </button>
          </form>

          <section className="dv-surface space-y-3 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">Recent Security Activity</h2>
              <span className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Role: {user?.role || 'member'}
              </span>
            </div>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No audit entries recorded yet.</p>
            ) : (
              <div className="dv-well divide-y divide-[var(--border-subtle)] rounded-xl">
                {auditLogs.map((log) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div>
                      <span className="font-mono-num font-semibold text-[var(--text-primary)]">{log.eventType}</span>
                      {log.actorIp && <span className="ml-2 text-[var(--text-muted)]">from {log.actorIp}</span>}
                    </div>
                    <span className="font-mono-num text-[var(--text-muted)]">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="dv-surface space-y-4 rounded-2xl p-6">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Data Export &amp; Account Deletion</h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExport}
                className="dv-btn-secondary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export My Data (JSON)</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  style={{ borderColor: 'var(--error-border)', color: 'var(--error-text)' }}
                  className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:opacity-90"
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
                    className="dv-btn-secondary rounded-lg px-3 py-2 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Security & IDE Tokens */}
        <div className="space-y-6 lg:col-span-5">
          <section className="dv-surface space-y-4 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-goal)]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Two-Factor Auth (TOTP MFA)
                </h2>
              </div>
              <span
                style={
                  user?.mfaEnabled
                    ? { backgroundColor: 'var(--emerald-bg)', color: 'var(--emerald-text)' }
                    : { backgroundColor: 'var(--amber-bg)', color: 'var(--amber-text)' }
                }
                className="rounded-md px-2.5 py-0.5 text-xs font-semibold"
              >
                {user?.mfaEnabled ? 'Enabled' : 'Not Enabled'}
              </span>
            </div>

            {!user?.mfaEnabled && !mfaSetup && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Protect your account with Google Authenticator, 1Password, or Authy. Secrets are encrypted at rest with
                  AES-256-GCM.
                </p>
                <button
                  type="button"
                  onClick={handleStartMfa}
                  className="dv-btn-primary rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Set Up Authenticator MFA
                </button>
              </div>
            )}

            {mfaSetup && (
              <form onSubmit={handleVerifyMfa} className="dv-well space-y-4 rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-4">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="Scan this QR code in your authenticator app"
                      width={150}
                      height={150}
                      className="rounded-lg bg-white p-2 shadow-sm"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-2 text-xs">
                    <p className="font-semibold text-[var(--text-primary)]">Scan QR code or enter key:</p>
                    <code className="font-mono-num block break-all rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-[var(--amber-text)]">
                      {mfaSetup.secretBase32}
                    </code>
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        required
                        placeholder="6-digit code"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        className="dv-input font-mono-num w-32 rounded-lg px-3 py-1.5 text-sm"
                      />
                      <button
                        type="submit"
                        className="dv-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {recoveryCodes.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--amber-bg)',
                  borderColor: 'var(--amber-border)'
                }}
                className="space-y-2 rounded-xl border p-4 text-xs"
              >
                <div className="font-semibold text-[var(--amber-text)]">
                  Single-Use Recovery Codes (Save these now—shown once only):
                </div>
                <div className="font-mono-num grid grid-cols-2 gap-2">
                  {recoveryCodes.map((c) => (
                    <div
                      key={c}
                      className="dv-well rounded px-2.5 py-1 text-center text-[var(--text-primary)]"
                    >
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
                  placeholder="Password or 6-digit code"
                  value={disableInput}
                  onChange={(e) => setDisableInput(e.target.value)}
                  className="dv-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  style={{ borderColor: 'var(--error-border)', color: 'var(--error-text)' }}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:opacity-90"
                >
                  Disable MFA
                </button>
              </form>
            )}
          </section>

          <section className="dv-surface space-y-4 rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[var(--text-primary)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {user?.hasPassword ? 'Change Password (Argon2id)' : 'Set Account Password'}
              </h2>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3">
              {user?.hasPassword && (
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="dv-input w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs text-[var(--text-muted)]">New Password (10+ chars)</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="dv-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="dv-btn-secondary w-full rounded-lg px-4 py-2 text-xs font-semibold"
              >
                Update Password
              </button>
            </form>
          </section>

          <section className="dv-surface space-y-4 rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">Connected IDE Tokens</h2>
            </div>

            <form onSubmit={handleCreateToken} className="flex flex-wrap gap-2">
              <input
                type="text"
                maxLength={64}
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                placeholder="Device label (e.g. Work Laptop)"
                className="dv-input min-w-0 flex-1 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                Generate Token
              </button>
            </form>

            {createdToken && (
              <div
                style={{
                  backgroundColor: 'var(--emerald-bg)',
                  borderColor: 'var(--emerald-border)',
                  color: 'var(--emerald-text)'
                }}
                className="rounded-lg border p-3 text-xs"
              >
                Copy now (shown once only):{' '}
                <code className="font-mono break-all text-[var(--text-primary)]">{createdToken}</code>
              </div>
            )}

            <div className="space-y-2">
              {tokens.map((t) => (
                <div
                  key={t.id}
                  className="dv-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-medium text-[var(--text-primary)]">{t.name}</span>{' '}
                    <span className="text-xs text-[var(--text-muted)]">({t.editor})</span>
                    {t.revokedAt && <span className="ml-2 text-xs text-[var(--error-text)]">Revoked</span>}
                  </div>
                  {!t.revokedAt && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(t.id)}
                      className="dv-btn-secondary rounded-lg px-2.5 py-1 text-xs"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
