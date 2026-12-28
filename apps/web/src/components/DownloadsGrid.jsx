'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Laptop, Smartphone, Terminal } from 'lucide-react';
import { GITHUB_REPO_URL } from './EcosystemBadges';

const VSIX_PATH = '/downloads/devora-vscode-0.1.0.vsix';
const ANDROID_RELEASE_URL = `${GITHUB_REPO_URL}/releases/latest/download/devora-android.apk`;
const CI_ARTIFACTS_URL = `${GITHUB_REPO_URL}/actions/workflows/ci-and-builds.yml`;

export default function DownloadsGrid() {
  const [apkQr, setApkQr] = useState('');
  const [copiedCmd, setCopiedCmd] = useState('');

  useEffect(() => {
    QRCode.toDataURL(ANDROID_RELEASE_URL, {
      width: 140,
      margin: 1,
      color: { dark: '#202020', light: '#FFFFFF' }
    })
      .then(setApkQr)
      .catch(() => {});
  }, []);

  function copyCommand(cmd, label) {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(label);
    setTimeout(() => setCopiedCmd(''), 2000);
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {/* 1. VS Code Extension */}
      <article className="dv-surface dv-surface-hover flex min-w-0 flex-col justify-between rounded-2xl p-6">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-plate-bg)] text-[var(--brand-plate-fg)]">
              <Laptop className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="dv-well font-mono-num rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
              v0.1.0 · .vsix
            </span>
          </div>

          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">VS Code Extension</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              Tracks active edits, characters added/deleted, and saves offline-first. Never reads source code or
              sensitive files.
            </p>
          </div>

          <div className="dv-well flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5">
            <code className="font-mono-num min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
              code --install-extension devora-vscode-0.1.0.vsix
            </code>
            <button
              type="button"
              onClick={() => copyCommand('code --install-extension devora-vscode-0.1.0.vsix', 'vsix')}
              aria-label="Copy VS Code install command"
              className="shrink-0 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {copiedCmd === 'vsix' ? <Check className="h-3.5 w-3.5 text-[var(--accent-goal)]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <a
            href={VSIX_PATH}
            download="devora-vscode-0.1.0.vsix"
            className="dv-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download .vsix (30 KB)</span>
          </a>
          <Link
            href="/onboarding"
            className="dv-btn-secondary inline-flex items-center justify-center rounded-xl px-3.5 py-2.5 text-xs font-semibold"
          >
            Pair IDE
          </Link>
        </div>
      </article>

      {/* 2. Android Companion APK */}
      <article className="dv-surface dv-surface-hover flex min-w-0 flex-col justify-between rounded-2xl p-6">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-plate-bg)] text-[var(--brand-plate-fg)]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              style={{
                backgroundColor: 'var(--emerald-bg)',
                borderColor: 'var(--emerald-border)',
                color: 'var(--emerald-text)'
              }}
              className="font-mono-num rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            >
              Android APK · CI Built
            </span>
          </div>

          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Devora Android App</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              Check your coding streak, view friend milestones, send kudos/nudges, and receive Quiet-Hours-aware streak
              reminders on mobile.
            </p>
          </div>

          <div className="dv-well flex items-center gap-4 rounded-xl p-3">
            {apkQr ? (
              <img
                src={apkQr}
                alt="Scan QR code to download Devora Android APK"
                width={84}
                height={84}
                className="shrink-0 rounded-lg bg-white p-1 shadow-sm"
              />
            ) : (
              <div className="h-[84px] w-[84px] shrink-0 rounded-lg bg-[var(--bg-elevated)]" />
            )}
            <div className="space-y-1 text-xs text-[var(--text-muted)]">
              <p className="font-semibold text-[var(--text-primary)]">Scan on Android to install</p>
              <p>Built automatically on every release via GitHub Actions Gradle pipeline.</p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <a
            href={ANDROID_RELEASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="dv-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download APK (Android)</span>
          </a>
          <a
            href={CI_ARTIFACTS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="dv-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
          >
            <span>CI Builds</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </article>

      {/* 3. Rust CLI & Neovim */}
      <article className="dv-surface dv-surface-hover flex min-w-0 flex-col justify-between rounded-2xl p-6 md:col-span-2 xl:col-span-1">
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-plate-bg)] text-[var(--brand-plate-fg)]">
              <Terminal className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="dv-well font-mono-num rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
              Rust CLI · Neovim Lua
            </span>
          </div>

          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Rust CLI &amp; Neovim</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              Prefer terminal editors? Use the native Rust CLI and lightweight Neovim plugin wired directly to the
              IDE-agnostic <code className="text-[var(--text-primary)]">/v1/activity/sync</code> endpoint.
            </p>
          </div>

          <div className="dv-well flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5">
            <code className="font-mono-num min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
              cargo install --path apps/cli-rust
            </code>
            <button
              type="button"
              onClick={() => copyCommand('cargo install --path apps/cli-rust', 'cli')}
              aria-label="Copy Rust CLI install command"
              className="shrink-0 rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {copiedCmd === 'cli' ? <Check className="h-3.5 w-3.5 text-[var(--accent-goal)]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <a
            href={`${GITHUB_REPO_URL}/tree/main/integrations/neovim`}
            target="_blank"
            rel="noopener noreferrer"
            className="dv-btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <span>View Neovim &amp; CLI Source</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </article>
    </div>
  );
}
