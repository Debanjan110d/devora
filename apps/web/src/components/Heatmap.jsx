'use client';

import { useState } from 'react';
import { buildHeatmapWeeks } from '../lib/heatmap';

const TIER_STYLES = [
  { backgroundColor: 'var(--heatmap-0)', borderColor: 'var(--heatmap-0-border)' },
  { backgroundColor: 'var(--heatmap-1)', borderColor: 'var(--heatmap-1-border)' },
  { backgroundColor: 'var(--heatmap-2)', borderColor: 'var(--heatmap-2-border)' },
  { backgroundColor: 'var(--heatmap-3)', borderColor: 'var(--heatmap-3-border)' },
  { backgroundColor: 'var(--heatmap-4)', borderColor: 'var(--heatmap-4-border)' }
];

export default function Heatmap({ days, endDate, goalMinEdits }) {
  const [hovered, setHovered] = useState(null);
  const weeks = buildHeatmapWeeks(days, endDate, goalMinEdits);

  return (
    <div className="min-w-0 space-y-3">
      <div className="min-w-0 max-w-full overflow-x-auto pb-2">
        <div
          className="inline-flex min-w-max gap-1 lg:gap-1.5"
          role="grid"
          aria-label="365-day coding consistency heatmap"
        >
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1 lg:gap-1.5" role="row">
              {week.map((cell, di) => {
                if (!cell) {
                  return <div key={di} className="h-3 w-3 lg:h-3.5 lg:w-3.5 xl:h-4 xl:w-4" aria-hidden="true" />;
                }
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onMouseEnter={() => setHovered(cell)}
                    onFocus={() => setHovered(cell)}
                    aria-label={`${cell.date}: ${cell.editEventCount} edits, goal ${cell.goalMet ? 'met' : 'not met'}`}
                    style={TIER_STYLES[cell.level]}
                    className="h-3 w-3 rounded-[3px] border transition-transform duration-150 hover:scale-125 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-primary)] lg:h-3.5 lg:w-3.5 xl:h-4 xl:w-4 xl:rounded-[4px]"
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <div className="font-mono-num min-h-[1rem]">
          {hovered ? (
            <span>
              <strong className="text-[var(--text-primary)]">{hovered.date}</strong> — {hovered.editEventCount} edits · +
              {hovered.charactersAdded} / -{hovered.charactersDeleted} chars · {hovered.filesModified} files ·{' '}
              <span className={hovered.goalMet ? 'text-[var(--emerald-text)]' : 'text-[var(--text-muted)]'}>
                {hovered.goalMet ? 'Goal met' : 'Below goal'}
              </span>
            </span>
          ) : (
            <span>Hover or focus any day cell to inspect activity totals.</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {TIER_STYLES.map((style, i) => (
            <span key={i} style={style} className="inline-block h-2.5 w-2.5 rounded-[2px] border" />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
