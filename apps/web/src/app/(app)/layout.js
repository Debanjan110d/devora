'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from '../../components/Navbar';
import { useAuth } from '../../components/AuthContext';

export default function AppShellLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const isPublicProfile = pathname?.startsWith('/u/');

  useEffect(() => {
    if (!loading && !user && !isPublicProfile) {
      router.replace('/login');
    }
  }, [loading, user, isPublicProfile, router]);

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      <Navbar />
      {loading && !user && !isPublicProfile ? (
        <main className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="dv-surface h-28 animate-pulse rounded-2xl" />
            ))}
          </div>
        </main>
      ) : (
        children
      )}
    </div>
  );
}
