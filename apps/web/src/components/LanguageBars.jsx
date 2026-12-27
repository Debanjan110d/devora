'use client';

import { computeLanguageBreakdown, formatNumber } from '../lib/heatmap';

export default function LanguageBars({ languages = [] }) {
  if (!languages || languages.length === 0) {
    return (
      <p className="text-sm text-[#9CA3AF]">
        No coding edits recorded in this window yet. Open a supported file in VS Code to begin tracking locally.
      </p>
    );
  }

  const rows = computeLanguageBreakdown(languages);

  return (
    <div className="space-y-3">
      {rows.map((lang) => (
        <div key={lang.languageId} className="space-y-1.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-[#E5E7EB]">{lang.languageId}</span>
            <span className="font-mono-num text-xs text-[#9CA3AF]">
              {formatNumber(lang.editEventCount)} edits ({lang.percentage}%) · +{formatNumber(lang.charactersAdded)} / -
              {formatNumber(lang.charactersDeleted)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#161C24]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.max(4, lang.percentage)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
