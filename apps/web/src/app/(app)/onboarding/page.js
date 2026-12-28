'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, Download, ExternalLink, Smartphone, Terminal } from 'lucide-react';
import { useAuth } from '../../../components/AuthContext';
import { api, getApiUrl } from '../../../lib/api';
import { buildVsCodeConnectUri } from '../../../lib/heatmap';

const PRESETS = {
  light: { label: 'Light', minEdits: 15, minChars: 100, minFiles: 1 },
  standard: { label: 'Standard (Recommended)', minEdits: 30, minChars: 250, minFiles: 1 },
  deep: { label: 'Deep', minEdits: 60, minChars: 600, minFiles: 2 }
};

export default function OnboardingPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const [timezone, setTimezone] = useState('UTC');
  const [preset, setPreset] = useState('standard');
  const [ideToken, setIdeToken] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const guessedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    if (user?.timezone && user.timezone !== 'UTC') {
      setTimezone(user.timezone);
    } else {
      setTimezone(guessedTz);
    }
  }, [user]);

  async function savePreferencesAndGenerateToken() {
    setError('');
    setSaving(true);
    try {
      const p = PRESETS[preset];
      const updated = await api.updateMe({
        timezone,
        goalMinEdits: p.minEdits,
        goalMinChars: p.minChars,
        goalMinFiles: p.minFiles
      });
      setUser(updated);

      if (!ideToken) {
        const res = await api.createToken('VS Code (Onboarding)', 'vscode');
        setIdeToken(res.token);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function copyToken() {
    if (!ideToken) return;
    navigator.clipboard.writeText(ideToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="mx-auto max-w-[1360px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-eyebrow)]">Setup &amp; Pairing</p>
        <h1
          style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
          className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
        >
          Configure your daily coding goal &amp; IDE
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Streaks are evaluated in your local timezone using meaningful edits and modified files—never idle open time.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="dv-surface space-y-6 rounded-2xl p-6 lg:col-span-6">
          <div className="space-y-2">
            <label htmlFor="tz-input" className="block text-sm font-semibold text-[var(--text-primary)]">
              IANA Timezone
            </label>
            <input
              id="tz-input"
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="dv-input w-full rounded-lg px-3 py-2 text-sm"
            />
            <p className="text-xs text-[var(--text-muted)]">
              Timezone changes are limited to once every 7 days to keep streaks fair.
            </p>
          </div>

          <div className="space-y-3">
            <span className="block text-sm font-semibold text-[var(--text-primary)]">Daily Activity Goal</span>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {Object.entries(PRESETS).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  style={
                    preset === key
                      ? { backgroundColor: 'var(--emerald-bg)', borderColor: 'var(--emerald-border)' }
                      : undefined
                  }
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    preset === key ? '' : 'dv-well hover:border-[var(--border-hover)]'
                  }`}
                >
                  <div className="text-sm font-bold text-[var(--text-primary)]">{item.label}</div>
                  <div className="font-mono-num mt-1 text-xs text-[var(--text-muted)]">
                    {item.minEdits} edits · {item.minChars} chars · {item.minFiles} file(s)
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-[var(--error-text)]">{error}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={savePreferencesAndGenerateToken}
              className="dv-btn-primary rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {saving ? 'Saving...' : ideToken ? 'Save Preferences' : 'Save & Generate VS Code Token'}
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="dv-btn-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
            >
              Go to Dashboard
            </button>
          </div>
        </section>

        <section className="dv-surface space-y-4 rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Terminal className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
            <h2 className="text-base font-bold">Install &amp; Pair Devora in VS Code</h2>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Install the <code className="text-[var(--text-primary)]">.vsix</code> extension package first, then pair
            using the generated token below.
          </p>

          <div className="dv-well space-y-3 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Step 1: Install the VS Code Extension (.vsix)
                </div>
                <div className="font-mono-num mt-1 text-[11px] text-[var(--text-muted)]">
                  code --install-extension devora-vscode-0.1.0.vsix
                </div>
              </div>
              <a
                href="/downloads/devora-vscode-0.1.0.vsix"
                download="devora-vscode-0.1.0.vsix"
                className="dv-btn-secondary inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5 text-[var(--accent-goal)]" aria-hidden="true" />
                <span>Download .vsix (26 KB)</span>
              </a>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Or in VS Code Extensions view (`Ctrl+Shift+X`), open the `...` menu →{' '}
              <strong>Install from VSIX...</strong>
            </p>
          </div>

          {ideToken && (
            <div
              style={{
                backgroundColor: 'var(--emerald-bg)',
                borderColor: 'var(--emerald-border)'
              }}
              className="space-y-3 rounded-xl border p-4"
            >
              <div className="text-xs font-bold text-[var(--text-primary)]">Step 2: Pair your account</div>
              <p className="text-xs text-[var(--text-muted)]">
                Once installed, click <strong>Open in VS Code</strong> or copy the token and run{' '}
                <code className="text-[var(--text-primary)]">Devora: Connect Account</code> in the Command Palette.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={buildVsCodeConnectUri(ideToken, getApiUrl())}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open in VS Code</span>
                </a>
                <button
                  type="button"
                  onClick={copyToken}
                  className="dv-btn-secondary inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-mono"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent-goal)]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : `${ideToken.slice(0, 18)}...`}</span>
                </button>
              </div>
            </div>
          )}

          <div className="dv-well flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div className="flex items-center gap-3">
              <Smartphone className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">Android Companion App (.apk)</div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Scan QR or download the latest Android APK from our Downloads hub.
                </p>
              </div>
            </div>
            <Link href="/downloads" className="dv-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold">
              Open Downloads
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
