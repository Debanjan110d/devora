import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeatmapWeeks,
  buildVsCodeConnectUri,
  computeActivityTier,
  computeLanguageBreakdown
} from '../src/lib/heatmap.js';

test('computeActivityTier assigns tiers 0..4 based on goal completion and edit volume', () => {
  assert.equal(computeActivityTier(null, 30), 0);
  assert.equal(computeActivityTier({ editEventCount: 0, saveEventCount: 0, goalMet: false }, 30), 0);
  assert.equal(computeActivityTier({ editEventCount: 12, saveEventCount: 1, goalMet: false }, 30), 1);
  assert.equal(computeActivityTier({ editEventCount: 30, saveEventCount: 1, goalMet: true }, 30), 2);
  assert.equal(computeActivityTier({ editEventCount: 50, saveEventCount: 2, goalMet: true }, 30), 3);
  assert.equal(computeActivityTier({ editEventCount: 95, saveEventCount: 4, goalMet: true }, 30), 4);
});

test('buildHeatmapWeeks generates 365 days ending on endDate aligned to Monday', () => {
  const weeks = buildHeatmapWeeks(
    [{ localDate: '2026-12-18', editEventCount: 40, goalMet: true, charactersAdded: 300, charactersDeleted: 20, filesModifiedEst: 2 }],
    '2026-12-18',
    30
  );
  const flat = weeks.flat().filter(Boolean);
  assert.equal(flat.at(-1).date, '2026-12-18');
  assert.equal(flat.at(-1).goalMet, true);
  assert.equal(flat.at(-1).level, 2);
  assert.ok(flat.length >= 365 && flat.length <= 371);
});

test('computeLanguageBreakdown calculates edit percentages accurately', () => {
  const res = computeLanguageBreakdown([
    { languageId: 'rust', editEventCount: 75 },
    { languageId: 'javascript', editEventCount: 25 }
  ]);
  assert.equal(res[0].percentage, 75);
  assert.equal(res[1].percentage, 25);
});

test('buildVsCodeConnectUri encodes token and apiUrl cleanly', () => {
  const uri = buildVsCodeConnectUri('dv_live_abc', 'http://localhost:8080');
  assert.equal(
    uri,
    'vscode://DebanjanDutta.devora-vscode/auth?token=dv_live_abc&apiUrl=http%3A%2F%2Flocalhost%3A8080'
  );
});
