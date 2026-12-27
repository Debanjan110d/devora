'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, ExternalLink, Terminal } from 'lucide-react';
import Navbar from '../../components/Navbar';
import { api, getApiUrl, getSessionToken } from '../../lib/api';
import { buildVsCodeConnectUri } from '../../lib/heatmap';

const PRESETS = {
  light: { label: 'Light', minEdits: 15, minChars: 100, minFiles: 1 },
  standard: { label: 'Standard (Recommended)', minEdits: 30, minChars: 250, minFiles: 1 },
  deep: { label: 'Deep', minEdits: 60, minChars: 600, minFiles: 2 }
};

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [timezone, setTimezone] = useState('UTC');
  const [preset, setPreset] = useState('standard');
  const [ideToken, setIdeToken] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getSessionToken()) {
      router.replace('/');
      return;
    }
    const guessedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setTimezone(guessedTz);
    api
      .getMe()
      .then((u) => {
        setUser(u);
        if (u.timezone && u.timezone !== 'UTC') {
          setTimezone(u.timezone);
        }
      })
      .catch(() => router.replace('/'));
  }, [router]);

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
    <div className="min-h-screen bg-[#0B0F14]">
      <Navbar user={user} />
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">Setup</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Configure your daily coding goal</h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Streaks are evaluated in your local timezone using meaningful edits and modified files—never idle open time.
          </p>
        </div>

        <section className="space-y-6 rounded-xl border border-[#1F2937] bg-[#11161D] p-6">
          <div className="space-y-2">
            <label htmlFor="tz-input" className="block text-sm font-medium text-white">
              IANA Timezone
            </label>
            <input
              id="tz-input"
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
            <p className="text-xs text-[#9CA3AF]">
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
                  className={`rounded-lg border p-3.5 text-left transition-colors ${
                    preset === key
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-[#1F2937] bg-[#0B0F14] hover:border-gray-600'
                  }`}
                >
                  <div className="text-sm font-semibold text-white">{item.label}</div>
                  <div className="font-mono-num mt-1 text-xs text-[#9CA3AF]">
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
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? 'Saving...' : ideToken ? 'Save Preferences' : 'Save & Generate VS Code Token'}
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="rounded-lg border border-[#1F2937] px-4 py-2 text-sm font-medium text-[#E5E7EB] hover:bg-[#161C24]"
            >
              Go to Dashboard
            </button>
          </div>
        </section>

        {ideToken && (
          <section className="space-y-4 rounded-xl border border-emerald-500/30 bg-[#11161D] p-6">
            <div className="flex items-center gap-2 text-emerald-400">
              <Terminal className="h-4 w-4" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Connect VS Code Extension (Opt-In Sync)</h2>
            </div>
            <p className="text-sm text-[#9CA3AF]">
              Click the pairing link below to store your scoped IDE token in VS Code SecretStorage, or copy the token
              and run <code className="text-white">Duo Pulse: Connect Account</code> in the Command Palette.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={buildVsCodeConnectUri(ideToken, getApiUrl())}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open in VS Code</span>
              </a>
              <button
                type="button"
                onClick={copyToken}
                className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F14] px-3 py-2 text-xs font-mono text-[#E5E7EB] hover:border-gray-600"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : `${ideToken.slice(0, 18)}...`}</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
