'use client';

import { useEffect, useState } from 'react';
import { Coffee, ExternalLink, Github, Heart, Star, X } from 'lucide-react';

export const GITHUB_REPO_URL = 'https://github.com/Debanjan110d/devora';
export const CHAI_SUPPORT_URL = process.env.NEXT_PUBLIC_CHAI_URL || '';

export function GitHubStarButton({ compact = false }) {
  const [stars, setStars] = useState(null);

  useEffect(() => {
    let active = true;
    try {
      const cached = window.sessionStorage.getItem('devora_gh_stars');
      if (cached !== null) {
        const parsed = Number(cached);
        if (Number.isFinite(parsed)) {
          setStars(parsed);
          return () => {};
        }
      }
    } catch {
      // ignore storage failure
    }

    fetch('https://api.github.com/repos/Debanjan110d/devora')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || typeof data.stargazers_count !== 'number') return;
        setStars(data.stargazers_count);
        try {
          window.sessionStorage.setItem('devora_gh_stars', String(data.stargazers_count));
        } catch {
          // ignore
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  return (
    <a
      href={GITHUB_REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Star Devora on GitHub"
      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 text-xs font-medium text-[var(--text-primary)] shadow-sm transition-colors duration-150 hover:border-[var(--border-hover)] hover:bg-[var(--bg-elevated)]"
    >
      <Github className="h-3.5 w-3.5" aria-hidden="true" />
      {!compact && <span className="hidden xl:inline">Source</span>}
      <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-well)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
        <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
        <span className="font-mono-num">{stars !== null ? stars : 'Star'}</span>
      </span>
    </a>
  );
}

export function ChaiSupportButton({ onOpen, compact = false }) {
  if (CHAI_SUPPORT_URL) {
    return (
      <a
        href={CHAI_SUPPORT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-opacity hover:opacity-90"
        style={{
          backgroundColor: 'var(--amber-bg)',
          borderColor: 'var(--amber-border)',
          color: 'var(--amber-text)'
        }}
      >
        <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
        <span className={compact ? 'hidden xl:inline' : ''}>Buy me a chai</span>
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        backgroundColor: 'var(--amber-bg)',
        borderColor: 'var(--amber-border)',
        color: 'var(--amber-text)'
      }}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-opacity hover:opacity-90"
    >
      <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
      <span className={compact ? 'hidden xl:inline' : ''}>Buy me a chai</span>
    </button>
  );
}

export function ChaiSupportModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chai-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="dv-surface w-full max-w-md rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              style={{
                backgroundColor: 'var(--amber-bg)',
                borderColor: 'var(--amber-border)',
                color: 'var(--amber-text)'
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border"
            >
              <Coffee className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="chai-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                Support Devora Over a Chai
              </h2>
              <p className="text-xs text-[var(--text-muted)]">Open-source &amp; privacy-first forever</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support dialog"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          Devora is built with zero ads, zero source-code collection, and open infrastructure. Every star and chai
          support helps keep free hosting, CI builds, and upcoming IDE integrations running smoothly.
        </p>

        <div className="mt-5 space-y-2.5">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="dv-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <Star className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Star Debanjan110d/devora on GitHub</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <a
            href="https://github.com/sponsors/Debanjan110d"
            target="_blank"
            rel="noopener noreferrer"
            className="dv-btn-secondary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <Heart className="h-4 w-4 text-[var(--accent-streak)]" aria-hidden="true" />
            <span>Sponsor on GitHub</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
