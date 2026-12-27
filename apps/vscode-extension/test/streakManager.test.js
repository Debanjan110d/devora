'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { StreakManager, shiftCalendarDate } = require('../src/streakManager');

test('evaluateDay enforces edits, qualifying chars, and modified files', () => {
  const sm = new StreakManager({ goalConfig: { goalPreset: 'standard' } });

  // Cursor-only / insufficient edits
  const navOnly = sm.evaluateDay({
    editEventCount: 0,
    qualifyingCharacters: 0,
    filesModified: 0
  });
  assert.equal(navOnly.goalMet, false);
  assert.equal(navOnly.progressRatio, 0);

  // Below threshold
  const partial = sm.evaluateDay({
    editEventCount: 29,
    qualifyingCharacters: 500,
    filesModified: 2
  });
  assert.equal(partial.goalMet, false);

  // Meets standard threshold (30 edits, 250 chars, 1 file)
  const met = sm.evaluateDay({
    editEventCount: 30,
    qualifyingCharacters: 250,
    filesModified: 1
  });
  assert.equal(met.goalMet, true);
  assert.equal(met.progressRatio, 1);
});

test('recordGoalCompleted advances streak across consecutive days and resets after gaps', () => {
  const sm = new StreakManager();

  assert.equal(sm.recordGoalCompleted('2026-12-16'), true);
  assert.equal(sm.recordGoalCompleted('2026-12-16'), false); // idempotent same day
  assert.equal(sm.state.currentStreak, 1);

  assert.equal(sm.recordGoalCompleted('2026-12-17'), true);
  assert.equal(sm.state.currentStreak, 2);
  assert.equal(sm.state.longestStreak, 2);

  // Missed 2026-12-18; checking snapshot on 2026-12-19 shows broken (0)
  assert.equal(sm.getSnapshot('2026-12-18').currentStreak, 2); // still alive during 12-18
  assert.equal(sm.getSnapshot('2026-12-19').currentStreak, 0); // broken by 12-19

  // Completing on 2026-12-19 restarts at 1 while preserving longestStreak = 2
  assert.equal(sm.recordGoalCompleted('2026-12-19'), true);
  assert.equal(sm.state.currentStreak, 1);
  assert.equal(sm.state.longestStreak, 2);
  assert.equal(sm.state.totalQualifyingDays, 3);
});

test('shiftCalendarDate handles month and year boundaries cleanly', () => {
  assert.equal(shiftCalendarDate('2026-01-01', -1), '2025-12-31');
  assert.equal(shiftCalendarDate('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftCalendarDate('2024-03-01', -1), '2024-02-29');
});
