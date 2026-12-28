'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Flame,
  LogOut,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  Users
} from 'lucide-react';
import { useAuth } from './AuthContext';
import ThemeToggle from './ThemeToggle';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: Activity },
  { href: '/friends', label: 'Friends', icon: Users },
  { href: '/quests', label: 'Quests', icon: Swords },
  { href: '/leaderboards', label: 'Leaderboard', icon: Trophy },
  { href: '/practice', label: 'Practice', icon: BookOpen },
  { href: '/settings', label: 'Settings', icon: Settings }
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  async function handleSignOut() {
    await signOut();
    router.push('/');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/35 bg-gradient-to-br from-amber-500/20 to-indigo-500/20 text-[var(--accent-streak)] shadow-sm">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight">Devora</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname?.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  style={
                    active
                      ? {
                          backgroundImage: 'var(--nav-active-bg)',
                          borderColor: 'var(--nav-active-border)'
                        }
                      : undefined
                  }
                  className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? 'text-[var(--text-primary)] shadow-sm'
                      : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[var(--accent-indigo)]' : 'text-[var(--text-muted)]'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user && (
            <Link
              href={`/u/${user.handle}`}
              className="hidden items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              {user.mfaEnabled && (
                <ShieldCheck
                  className="h-3.5 w-3.5 text-[var(--accent-goal)]"
                  aria-label="MFA Enabled"
                />
              )}
              <span>@{user.handle}</span>
            </Link>
          )}
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors duration-150 hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <Link
              href="/"
              className="dv-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile"
        className="flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-nav)] px-1 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[var(--accent-indigo)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
