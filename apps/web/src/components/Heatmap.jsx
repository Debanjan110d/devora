'use client';

import { useState } from 'react';
import { buildHeatmapWeeks } from '../lib/heatmap';

const TIER_CLASSES = [
  'bg-[#161C24] border-[#1F2937]',
  'bg-emerald-950/80 border-emerald-900',
  'bg-emerald-700/80 border-emerald-600',
  'bg-emerald-500/85 border-emerald-400',
  'bg-emerald-400 border-emerald-300'
];

export default function Heatmap({ days, endDate, goalMinEdits }) {
  const [hovered, setHovered] = useState(null);
  const weeks = buildHeatmapWeeks(days, endDate, goalMinEdits);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex gap-1" role="grid" aria-label="365-day coding consistency heatmap">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1" role="row">
              {week.map((cell, di) => {
                if (!cell) {
                  return <div key={di} className="h-3 w-3" aria-hidden="true" />;
                }
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onMouseEnter={() => setHovered(cell)}
                    onFocus={() => setHovered(cell)}
                    aria-label={`${cell.date}: ${cell.editEventCount} edits, goal ${cell.goalMet ? 'met' : 'not met'}`}
                    className={`h-3 w-3 rounded-[2px] border transition-transform hover:scale-125 focus:outline-none focus:ring-1 focus:ring-amber-400 ${TIER_CLASSES[cell.level]}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
        <div className="font-mono-num min-h-[1rem]">
          {hovered ? (
            <span>
              <strong className="text-[#E5E7EB]">{hovered.date}</strong> — {hovered.editEventCount} edits · +
              {hovered.charactersAdded} / -{hovered.charactersDeleted} chars · {hovered.filesModified} files ·{' '}
              <span className={hovered.goalMet ? 'text-emerald-400' : 'text-[#9CA3AF]'}>
                {hovered.goalMet ? 'Goal met' : 'Below goal'}
              </span>
            </span>
          ) : (
            <span>Hover or focus any day cell to inspect activity totals.</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {TIER_CLASSES.map((cls, i) => (
            <span key={i} className={`inline-block h-2.5 w-2.5 rounded-[2px] border ${cls}`} />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
