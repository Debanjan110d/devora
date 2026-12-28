'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../components/AuthContext';
import DownloadsGrid from '../../components/DownloadsGrid';
import Navbar from '../../components/Navbar';
import PublicHeader from '../../components/PublicHeader';

export default function DownloadsPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      {user ? <Navbar /> : <PublicHeader />}

      <main className="mx-auto max-w-[1360px] space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              Install Devora Everywhere
            </p>
            <h1
              style={{ fontFamily: 'var(--font-display), var(--font-sans), sans-serif' }}
              className="mt-1 text-3xl font-bold tracking-tight text-[var(--text-primary)]"
            >
              VS Code Extension, Android App &amp; CLI
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-muted)]">
              Install the offline-first IDE extension, scan or download the Android APK companion, and pair with a
              scoped token in under 60 seconds.
            </p>
          </div>

          <Link
            href={user ? '/onboarding' : '/signup'}
            className="dv-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <span>{user ? 'Open Pairing & Token Setup' : 'Create Account to Pair IDE'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <DownloadsGrid />
      </main>
    </div>
  );
}
