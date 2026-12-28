'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Download, ExternalLink, Terminal } from 'lucide-react';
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
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">Setup</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Configure your daily coding goal &amp; IDE</h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Streaks are evaluated in your local timezone using meaningful edits and modified files—never idle open time.
        </p>
      </div>

      <section className="space-y-6 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <div className="space-y-2">
          <label htmlFor="tz-input" className="block text-sm font-medium text-white">
            IANA Timezone
          </label>
          <input
            id="tz-input"
            type="text"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
          <p className="text-xs text-[#94A3B8]">
            Timezone changes are limited to once every 7 days to keep streaks fair.
          </p>
        </div>

        <div className="space-y-3">
          <span className="block text-sm font-medium text-white">Daily Activity Goal</span>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(PRESETS).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  preset === key
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-[#1E293B] bg-[#06090F] hover:border-[#334155]'
                }`}
              >
                <div className="text-sm font-semibold text-white">{item.label}</div>
                <div className="font-mono-num mt-1 text-xs text-[#94A3B8]">
                  {item.minEdits} edits · {item.minChars} chars · {item.minFiles} file(s)
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={savePreferencesAndGenerateToken}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : ideToken ? 'Save Preferences' : 'Save & Generate VS Code Token'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="rounded-lg border border-[#1E293B] px-4 py-2 text-sm font-medium text-[#F1F5F9] hover:bg-[#141C28]"
          >
            Go to Dashboard
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0D121A] p-6">
        <div className="flex items-center gap-2 text-sky-400">
          <Terminal className="h-4 w-4" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">Install &amp; Pair Devora in VS Code</h2>
        </div>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          Since Devora is not yet on the public VS Code Marketplace, install the VSIX package first (otherwise VS Code shows
          &quot;extension cannot be installed because it was not found&quot;), then pair using the button or token below.
        </p>

        <div className="space-y-3 rounded-xl border border-[#1E293B] bg-[#06090F] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">Step 1: Install the VS Code Extension (.vsix)</div>
              <div className="font-mono-num mt-1 text-[11px] text-[#94A3B8]">
                code --install-extension devora-vscode-0.1.0.vsix
              </div>
            </div>
            <a
              href="/downloads/devora-vscode-0.1.0.vsix"
              download="devora-vscode-0.1.0.vsix"
              className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#141C28] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#334155]"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Download .vsix (23 KB)</span>
            </a>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            Or in VS Code Extensions view (`Ctrl+Shift+X`), open the `...` menu → <strong>Install from VSIX...</strong>
          </p>
        </div>

        {ideToken && (
          <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <div className="text-xs font-semibold text-white">Step 2: Pair your account</div>
            <p className="text-xs text-[#94A3B8]">
              Once installed, click <strong>Open in VS Code</strong> or copy the token and run{' '}
              <code className="text-white">Devora: Connect Account</code> in the Command Palette.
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
                className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#06090F] px-3 py-2 text-xs font-mono text-[#F1F5F9] hover:border-[#334155]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : `${ideToken.slice(0, 18)}...`}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
