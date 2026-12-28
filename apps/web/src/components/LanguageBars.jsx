'use client';

import { computeLanguageBreakdown, formatNumber } from '../lib/heatmap';

export default function LanguageBars({ languages = [] }) {
  if (!languages || languages.length === 0) {
    return (
      <p className="text-sm text-[#94A3B8]">
        No coding edits recorded in this window yet. Install the VS Code extension or CLI to start tracking locally.
      </p>
    );
  }

  const rows = computeLanguageBreakdown(languages);

  return (
    <div className="space-y-3.5">
      {rows.map((lang) => (
        <div key={lang.languageId} className="space-y-1.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-[#F1F5F9]">{lang.languageId}</span>
            <span className="font-mono-num text-xs text-[#94A3B8]">
              {formatNumber(lang.editEventCount)} edits ({lang.percentage}%) · +{formatNumber(lang.charactersAdded)} / -
              {formatNumber(lang.charactersDeleted)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#141C28]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${Math.max(4, lang.percentage)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
