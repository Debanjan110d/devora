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
    <header className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#06090F]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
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
                  className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    active
                      ? 'border border-[#334155] bg-[#141C28] text-white'
                      : 'border border-transparent text-[#94A3B8] hover:bg-[#0D121A] hover:text-[#F1F5F9]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-sky-400' : 'text-[#94A3B8]'}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {user && (
            <Link
              href={`/u/${user.handle}`}
              className="hidden items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0D121A] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors duration-150 hover:border-[#334155] hover:text-white sm:inline-flex"
            >
              {user.mfaEnabled && (
                <ShieldCheck
                  className="h-3.5 w-3.5 text-emerald-400"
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
              className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0D121A] px-2.5 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors duration-150 hover:border-[#334155] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <Link
              href="/"
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile"
        className="flex items-center justify-around border-t border-[#1E293B] bg-[#06090F] px-2 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-sky-400' : 'text-[#94A3B8]'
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
