/**
 * Builds a 53-week x 7-day heatmap matrix ending on `endDateStr` (YYYY-MM-DD).
 * Activity tier reflects activity-first goal completion and edit volume.
 */
export function buildHeatmapWeeks(days = [], endDateStr, goalMinEdits = 30) {
  const byDate = new Map();
  for (const d of days) {
    byDate.set(d.localDate, d);
  }

  const [y, m, day] = endDateStr.split('-').map(Number);
  const endUtc = new Date(Date.UTC(y, m - 1, day));
  const startUtc = new Date(Date.UTC(y, m - 1, day - 364));

  // Align start backward to Monday (0 = Mon ... 6 = Sun)
  const jsDay = startUtc.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMon = (jsDay + 6) % 7;
  const gridStart = new Date(startUtc.getTime() - offsetFromMon * 86400_000);

  const weeks = [];
  let cursor = gridStart;
  while (cursor <= endUtc) {
    const week = [];
    for (let i = 0; i < 7; i += 1) {
      if (cursor > endUtc) {
        week.push(null);
      } else {
        const iso = cursor.toISOString().slice(0, 10);
        const record = byDate.get(iso) || null;
        const level = computeActivityTier(record, goalMinEdits);
        week.push({
          date: iso,
          level,
          editEventCount: record?.editEventCount || 0,
          charactersAdded: record?.charactersAdded || 0,
          charactersDeleted: record?.charactersDeleted || 0,
          filesModified: record?.filesModifiedEst || 0,
          goalMet: Boolean(record?.goalMet)
        });
      }
      cursor = new Date(cursor.getTime() + 86400_000);
    }
    weeks.push(week);
  }
  return weeks;
}

export function computeActivityTier(record, goalMinEdits = 30) {
  if (!record || (record.editEventCount === 0 && record.saveEventCount === 0)) {
    return 0;
  }
  if (!record.goalMet) {
    return 1;
  }
  if (record.editEventCount >= goalMinEdits * 3) {
    return 4;
  }
  if (record.editEventCount >= goalMinEdits * 1.5) {
    return 3;
  }
  return 2;
}

export function formatNumber(n) {
  return new Intl.NumberFormat('en-US').format(Number(n || 0));
}

export function computeLanguageBreakdown(languages = []) {
  const totalEdits = languages.reduce((acc, l) => acc + (l.editEventCount || 0), 0);
  return languages.map((l) => ({
    ...l,
    percentage: totalEdits > 0 ? Math.round(((l.editEventCount || 0) / totalEdits) * 100) : 0
  }));
}

export function buildVsCodeConnectUri(token, apiUrl) {
  const params = new URLSearchParams({ token, apiUrl });
  return `vscode://DebanjanDutta.devora-vscode/auth?${params.toString()}`;
}
