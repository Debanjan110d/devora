'use client';

import { Suspense } from 'react';
import OAuthCallbackView from '../../../../components/OAuthCallbackView';

export default function GithubCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06090F]" />}>
      <OAuthCallbackView provider="GitHub" />
    </Suspense>
  );
}
