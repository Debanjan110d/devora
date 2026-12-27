'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, BookOpen, Flame, LogOut, Settings, Swords, Trophy, Users } from 'lucide-react';
import { setSessionToken } from '../lib/api';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: Activity },
  { href: '/friends', label: 'Friends', icon: Users },
  { href: '/quests', label: 'Quests', icon: Swords },
  { href: '/leaderboards', label: 'Leaderboard', icon: Trophy },
  { href: '/practice', label: 'Practice', icon: BookOpen },
  { href: '/settings', label: 'Settings', icon: Settings }
];

export default function Navbar({ user }) {
  const pathname = usePathname();
  const router = useRouter();

  function handleSignOut() {
    setSessionToken(null);
    router.push('/');
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2937] bg-[#0B0F14]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>Duo Pulse</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname?.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#161C24] text-white'
                      : 'text-[#9CA3AF] hover:bg-[#11161D] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <Link
              href={`/u/${user.handle}`}
              className="hidden rounded-md border border-[#1F2937] bg-[#11161D] px-2.5 py-1 text-xs font-medium text-[#E5E7EB] hover:border-gray-600 md:inline-block"
            >
              @{user.handle}
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-1.5 rounded-md border border-[#1F2937] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-gray-600 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <nav aria-label="Mobile" className="flex items-center justify-around border-t border-[#1F2937] px-2 py-1.5 sm:hidden">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                active ? 'bg-[#161C24] text-white' : 'text-[#9CA3AF]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
