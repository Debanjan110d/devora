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
      router.replace('/');
    }
  }, [loading, user, isPublicProfile, router]);

  return (
    <div className="min-h-screen bg-[#06090F] text-[#F1F5F9]">
      <Navbar />
      {loading && !user && !isPublicProfile ? (
        <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl border border-[#1E293B] bg-[#0D121A]"
              />
            ))}
          </div>
        </main>
      ) : (
        children
      )}
    </div>
  );
}
