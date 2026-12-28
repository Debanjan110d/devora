'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Coffee,
  Download,
  Flame,
  Github,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import DevoraLogo from '../components/DevoraLogo';
import DownloadsGrid from '../components/DownloadsGrid';
import { ChaiSupportModal, GITHUB_REPO_URL } from '../components/EcosystemBadges';
import PublicHeader from '../components/PublicHeader';

const SAMPLE_WEEK = [
  { day: 'Mon', edits: 42, chars: 680, met: true },
  { day: 'Tue', edits: 65, chars: 1120, met: true },
  { day: 'Wed', edits: 38, chars: 510, met: true },
  { day: 'Thu', edits: 84, chars: 1490, met: true },
  { day: 'Fri', edits: 51, chars: 830, met: true },
  { day: 'Sat', edits: 14, chars: 190, met: false },
  { day: 'Sun', edits: 49, chars: 740, met: true }
];

const SAMPLE_LANGS = [
  { name: 'Rust', share: 48, edits: 184 },
  { name: 'TypeScript', share: 34, edits: 129 },
  { name: 'Python', share: 18, edits: 69 }
];

const SECURITY_PILLARS = [
  { title: 'Argon2id Hashing', desc: 'Memory-hard password verification with zero plaintext storage.' },
  { title: 'HttpOnly + CSRF', desc: 'Rotating session cookies hardened with HMAC-bound double-submit tokens.' },
  { title: 'TOTP MFA + Recovery', desc: 'AES-256-GCM encrypted authenticator secrets & 8 single-use recovery codes.' },
  { title: 'Row-Level Isolation', desc: 'Supabase Postgres locked behind least-privilege roles & audit logging.' }
];

export default function HomePage() {
  const { user } = useAuth();
  const [previewPreset, setPreviewPreset] = useState('standard');
  const [chaiOpen, setChaiOpen] = useState(false);

  const presetThresholds = {
    light: { label: 'Light', edits: 15, chars: 100, files: 1 },
    standard: { label: 'Standard', edits: 30, chars: 250, files: 1 },
    deep: { label: 'Deep Focus', edits: 60, chars: 600, files: 2 }
  };
  const currentThreshold = presetThresholds[previewPreset];

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      <PublicHeader />

      {/* Centered Editorial Hero */}
      <section className="mx-auto max-w-[1360px] px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 flex justify-center">
            <span
              style={{
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--pill-border)',
                color: 'var(--pill-text)'
              }}
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold tracking-wide"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-goal)]" aria-hidden="true" />
              <span>Open Source · Activity-First · Zero Source Code Uploaded</span>
            </span>
          </div>

          <h1
            style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
            className="text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-6xl xl:text-[4.25rem] xl:leading-[1.08]"
          >
            Build coding consistency{' '}
            <span className="dv-title-gradient">without sharing your code.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
            Devora captures real document edits, modified files, and language momentum locally inside VS Code and Neovim—turning daily engineering discipline into shared streaks, friend quests, and mobile accountability.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={user ? '/dashboard' : '/signup'}
              className="dv-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <span>{user ? 'Open Your Dashboard' : 'Get Started Free'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#downloads"
              className="dv-btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Get VS Code &amp; Android App</span>
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="dv-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              <span>GitHub</span>
            </a>
          </div>
        </div>

        {/* One Bright Visual Moment: Framed Interactive Studio Preview */}
        <div className="relative mx-auto mt-14 max-w-[1180px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-amber-500/15 via-stone-400/10 to-emerald-500/15 blur-2xl"
          />

          <div className="dv-surface overflow-hidden rounded-3xl p-5 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-3">
                <DevoraLogo showWordmark showTagline size="sm" badge />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Preview Goal Preset:
                </span>
                <div className="dv-well inline-flex rounded-xl p-1" role="group" aria-label="Goal threshold preview">
                  {Object.entries(presetThresholds).map(([key, item]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPreviewPreset(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        previewPreset === key
                          ? 'bg-[var(--brand-plate-bg)] text-[var(--brand-plate-fg)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="dv-well rounded-2xl p-5 lg:col-span-7">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Sample Weekly Cadence (Illustrative)
                    </span>
                    <h2 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                      Qualifying Coding Days · {currentThreshold.label} Goal
                    </h2>
                  </div>
                  <span
                    style={{
                      backgroundColor: 'var(--amber-bg)',
                      borderColor: 'var(--amber-border)',
                      color: 'var(--amber-text)'
                    }}
                    className="font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold"
                  >
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    6 / 7 days met
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-2.5">
                  {SAMPLE_WEEK.map((d) => {
                    const met = d.edits >= currentThreshold.edits && d.chars >= currentThreshold.chars;
                    return (
                      <div key={d.day} className="space-y-1.5 text-center">
                        <div
                          style={
                            met
                              ? {
                                  backgroundColor: 'var(--emerald-bg)',
                                  borderColor: 'var(--emerald-border)',
                                  color: 'var(--emerald-text)'
                                }
                              : undefined
                          }
                          className={`flex h-20 flex-col items-center justify-end rounded-xl border p-2 transition-all ${
                            met ? '' : 'bg-[var(--bg-surface-solid)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <span className="font-mono-num text-sm font-bold">{d.edits}</span>
                          <span className="text-[10px] opacity-80">edits</span>
                        </div>
                        <span className="block text-xs font-medium text-[var(--text-muted)]">{d.day}</span>
                      </div>
                    );
                  })}
                </div>

                <p className="mt-4 text-xs text-[var(--text-muted)]">
                  Threshold:{' '}
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                    {currentThreshold.edits}
                  </span>{' '}
                  edits ·{' '}
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                    {currentThreshold.chars}
                  </span>{' '}
                  anti-paste capped chars ·{' '}
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                    {currentThreshold.files}
                  </span>{' '}
                  modified file(s).
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                <div className="dv-well rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>Language Momentum</span>
                    <Sparkles className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
                  </div>
                  <div className="mt-4 space-y-3">
                    {SAMPLE_LANGS.map((l) => (
                      <div key={l.name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-[var(--text-primary)]">{l.name}</span>
                          <span className="font-mono-num text-[var(--text-muted)]">
                            {l.edits} edits ({l.share}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                          <div
                            className="h-full rounded-full bg-[var(--brand-plate-bg)]"
                            style={{ width: `${l.share}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="dv-well flex items-center justify-between gap-4 rounded-2xl p-5">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Privacy Guarantee
                    </div>
                    <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                      Source code never leaves your IDE
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Local HMAC hashes only—<code className="text-[var(--text-primary)]">document.getText()</code> is never read.
                    </p>
                  </div>
                  <CheckCircle2 className="h-7 w-7 shrink-0 text-[var(--accent-goal)]" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Feature Architecture */}
      <section id="features" className="mx-auto max-w-[1360px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Built for Engineers
            </p>
            <h2
              style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
              className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
            >
              Everything needed to build a sustainable coding habit
            </h2>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="dv-surface dv-surface-hover rounded-2xl p-6 lg:col-span-7">
            <Code2 className="h-5 w-5 text-[var(--accent-goal)]" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
              Activity-First Signal Filter (No Fake Time Inflation)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              Keeping an editor open overnight or flipping tabs earns zero streak credit. Devora classifies real
              document edits, anti-paste capped character diffs, file modifications, and explicit saves locally before
              syncing compact daily rollups.
            </p>
          </div>

          <div className="dv-surface dv-surface-hover rounded-2xl p-6 lg:col-span-5">
            <Lock className="h-5 w-5 text-[var(--accent-streak)]" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">Zero-Code Privacy Boundary</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              Sensitive directories (<code className="text-[var(--text-primary)]">.env*</code>,{' '}
              <code className="text-[var(--text-primary)]">*.pem</code>,{' '}
              <code className="text-[var(--text-primary)]">node_modules/</code>) are dropped locally. File paths and
              repo names never appear in API payloads or social feeds.
            </p>
          </div>

          <div className="dv-surface dv-surface-hover rounded-2xl p-6 lg:col-span-5">
            <Users className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
              Shared Friend Streaks &amp; 7-Day Quests
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              Celebrate daily milestones with kudos &amp; nudges, team up in 7-day co-op friend quests, and compete on
              fair weekly boards ranked by qualifying days first.
            </p>
          </div>

          <div id="security" className="dv-surface dv-surface-hover rounded-2xl p-6 lg:col-span-7">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[var(--text-primary)]" aria-hidden="true" />
              <h3 className="text-lg font-bold text-[var(--text-primary)]">Hardened Security Architecture</h3>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SECURITY_PILLARS.map((item) => (
                <div key={item.title} className="dv-well rounded-xl p-3.5">
                  <div className="text-xs font-bold text-[var(--text-primary)]">{item.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Downloads Section (VS Code .vsix + Android APK + Rust CLI) */}
      <section id="downloads" className="mx-auto max-w-[1360px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Multi-Platform Ecosystem
            </p>
            <h2
              style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
              className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
            >
              Download Devora for Desktop, IDE &amp; Mobile
            </h2>
          </div>
          <Link
            href="/signup"
            className="text-sm font-semibold text-[var(--text-primary)] underline-offset-4 hover:underline"
          >
            Create account to generate IDE pairing token &rarr;
          </Link>
        </div>

        <DownloadsGrid />
      </section>

      {/* Editorial Footer */}
      <footer className="mt-8 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]/60 py-10">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <DevoraLogo showWordmark showTagline badge size="sm" />

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--text-muted)]">
            <a href="#downloads" className="hover:text-[var(--text-primary)]">
              Downloads
            </a>
            <Link href="/login" className="hover:text-[var(--text-primary)]">
              Sign In
            </Link>
            <Link href="/signup" className="hover:text-[var(--text-primary)]">
              Create Account
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
            >
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              <span>GitHub</span>
            </a>
            <button
              type="button"
              onClick={() => setChaiOpen(true)}
              className="inline-flex items-center gap-1 text-[var(--amber-text)] hover:underline"
            >
              <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buy me a chai</span>
            </button>
          </div>
        </div>
      </footer>

      <ChaiSupportModal open={chaiOpen} onClose={() => setChaiOpen(false)} />
    </div>
  );
}
