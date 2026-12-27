'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ActivityProcessor, ACTIVITY_TYPES } = require('../src/activityProcessor');

const SAMPLE_META = {
  languageId: 'javascript',
  projectHash: 'a'.repeat(64),
  fileHash: null,
  localFileKey: 'b'.repeat(64)
};

test('processTextChange computes insertions, deletions, and multi-cursor edits', () => {
  let now = 1_700_000_000_000;
  const processor = new ActivityProcessor({ nowFn: () => now });

  const evt = processor.processTextChange({
    metadata: SAMPLE_META,
    contentChanges: [
      { text: 'const x = 1;', rangeLength: 0 },
      { text: 'y', rangeLength: 5 }
    ]
  });

  assert.equal(evt.activityType, ACTIVITY_TYPES.EDITING);
  assert.equal(evt.charactersAdded, 13);
  assert.equal(evt.charactersDeleted, 5);
  assert.equal(evt.qualifyingCharacters, 18);
  assert.equal(evt.largePasteEvents, 0);
  assert.equal(evt.editEventCount, 1);
  assert.equal(evt.saveEventCount, 0);
});

test('processTextChange ignores empty contentChanges', () => {
  const processor = new ActivityProcessor();
  assert.equal(processor.processTextChange({ metadata: SAMPLE_META, contentChanges: [] }), null);
  assert.equal(
    processor.processTextChange({
      metadata: SAMPLE_META,
      contentChanges: [{ text: '', rangeLength: 0 }]
    }),
    null
  );
});

test('processTextChange caps qualifying chars for large pastes (>300 chars) while preserving raw counts', () => {
  const processor = new ActivityProcessor({
    largePasteThreshold: 300,
    largePasteQualifyingCap: 30
  });

  const hugeBlock = 'x'.repeat(2000);
  const evt = processor.processTextChange({
    metadata: SAMPLE_META,
    contentChanges: [{ text: hugeBlock, rangeLength: 10 }]
  });

  assert.equal(evt.charactersAdded, 2000);
  assert.equal(evt.charactersDeleted, 10);
  assert.equal(evt.largePasteEvents, 1);
  assert.equal(evt.qualifyingCharacters, 40); // 30 cap + 10 deleted
  assert.equal(evt.editEventCount, 1);
});

test('sessionId rotates only after >15 minutes of inactivity', () => {
  let now = 1_700_000_000_000;
  const processor = new ActivityProcessor({ nowFn: () => now });

  const first = processor.processTextChange({
    metadata: SAMPLE_META,
    contentChanges: [{ text: 'a', rangeLength: 0 }]
  });

  now += 5 * 60 * 1000; // +5 min
  const second = processor.processSave(SAMPLE_META);
  assert.equal(second.sessionId, first.sessionId);

  now += 16 * 60 * 1000; // +16 min
  const third = processor.processTextChange({
    metadata: SAMPLE_META,
    contentChanges: [{ text: 'b', rangeLength: 0 }]
  });
  assert.notEqual(third.sessionId, first.sessionId);
});

test('navigation and focus events never contribute edit or save counts', () => {
  const processor = new ActivityProcessor();
  const nav = processor.processNavigation(SAMPLE_META);
  assert.equal(nav.activityType, ACTIVITY_TYPES.NAVIGATION);
  assert.equal(nav.editEventCount, 0);
  assert.equal(nav.saveEventCount, 0);
  assert.equal(nav.qualifyingCharacters, 0);

  const focus = processor.processFocusChange(false);
  assert.equal(focus.activityType, ACTIVITY_TYPES.IDE_FOCUS);
  assert.equal(focus.focused, false);
});
