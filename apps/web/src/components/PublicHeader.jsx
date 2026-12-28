'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import DevoraLogo from './DevoraLogo';
import { ChaiSupportButton, ChaiSupportModal, GitHubStarButton } from './EcosystemBadges';
import ThemeToggle from './ThemeToggle';

export default function PublicHeader() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [chaiOpen, setChaiOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="rounded-md text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
            >
              <DevoraLogo showWordmark badge size="md" />
            </Link>

            <nav aria-label="Landing Navigation" className="hidden items-center gap-6 lg:flex">
              <a
                href="#features"
                className="text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                Features
              </a>
              <a
                href="#downloads"
                className="text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                Downloads
              </a>
              <a
                href="#security"
                className="text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                Security
              </a>
            </nav>
          </div>

          <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
            <GitHubStarButton />
            <ChaiSupportButton onOpen={() => setChaiOpen(true)} />
            <ThemeToggle />
            <span className="mx-0.5 h-5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
            {user ? (
              <Link
                href="/dashboard"
                className="dv-btn-primary whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="dv-btn-secondary whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="dv-btn-primary whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              className="dv-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-lg"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <GitHubStarButton />
                <ChaiSupportButton onOpen={() => setChaiOpen(true)} />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs font-medium text-[var(--text-secondary)]">
                <a href="#features" onClick={() => setMenuOpen(false)} className="dv-well rounded-lg py-2">
                  Features
                </a>
                <a href="#downloads" onClick={() => setMenuOpen(false)} className="dv-well rounded-lg py-2">
                  Downloads
                </a>
                <a href="#security" onClick={() => setMenuOpen(false)} className="dv-well rounded-lg py-2">
                  Security
                </a>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {user ? (
                  <Link
                    href="/dashboard"
                    className="dv-btn-primary col-span-2 rounded-lg py-2.5 text-center text-xs font-semibold"
                  >
                    Open Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/login"
                      className="dv-btn-secondary rounded-lg py-2.5 text-center text-xs font-semibold"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/signup"
                      className="dv-btn-primary rounded-lg py-2.5 text-center text-xs font-semibold"
                    >
                      Get Started
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <ChaiSupportModal open={chaiOpen} onClose={() => setChaiOpen(false)} />
    </>
  );
}
