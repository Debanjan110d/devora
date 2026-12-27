'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { StorageManager } = require('../src/storageManager');
const { StreakManager } = require('../src/streakManager');
const { StatisticsManager } = require('../src/statisticsManager');
const { ACTIVITY_TYPES } = require('../src/activityProcessor');

function createMemorySecretStore() {
  const map = new Map();
  return {
    async get(k) {
      return map.get(k);
    },
    async store(k, v) {
      map.set(k, v);
    },
    async delete(k) {
      map.delete(k);
    }
  };
}

async function createTempDirOnD() {
  const dir = path.join('D:\\tmp\\duopulse-tests', crypto.randomUUID());
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

test('StorageManager + StatisticsManager persist daily summaries, handle midnight rollover, export, and clear', async () => {
  const tmpDir = await createTempDirOnD();
  try {
    const secrets = createMemorySecretStore();
    const storage = new StorageManager({ storageDir: tmpDir, secretStorage: secrets });
    await storage.init();

    const salt1 = await storage.getOrCreateLocalSalt();
    assert.equal(salt1.length, 64);
    assert.equal(await storage.getOrCreateLocalSalt(), salt1);

    let fakeNow = new Date('2026-12-18T23:55:00.000Z');
    const streak = new StreakManager({ goalConfig: { goalPreset: 'custom', customGoal: { minEdits: 5, minChars: 20, minFiles: 1 } } });
    const stats = new StatisticsManager({
      storageManager: storage,
      streakManager: streak,
      nowDateFn: () => fakeNow,
      timeZone: 'UTC'
    });
    await stats.init();

    // Navigation alone does not complete goal
    await stats.recordEvent({
      activityType: ACTIVITY_TYPES.NAVIGATION,
      languageId: 'rust',
      localFileKey: 'file-1'
    });
    assert.equal(stats.getSnapshot().summary.goalMet, false);
    assert.equal(stats.getSnapshot().summary.navigationEvents, 1);

    // 5 meaningful edits satisfy custom goal
    for (let i = 0; i < 5; i += 1) {
      await stats.recordEvent({
        activityType: ACTIVITY_TYPES.EDITING,
        languageId: 'rust',
        localFileKey: 'file-1',
        charactersAdded: 5,
        charactersDeleted: 1,
        qualifyingCharacters: 6,
        largePasteEvents: 0,
        editEventCount: 1
      });
    }
    await stats.recordEvent({
      activityType: ACTIVITY_TYPES.SAVING,
      languageId: 'rust',
      localFileKey: 'file-1',
      saveEventCount: 1
    });

    const snapDay1 = stats.getSnapshot();
    assert.equal(snapDay1.summary.goalMet, true);
    assert.equal(snapDay1.summary.filesModified, 1);
    assert.equal(snapDay1.summary.languages.rust.editEventCount, 5);
    assert.equal(snapDay1.streak.currentStreak, 1);

    // Advance clock across midnight to 2026-12-19
    fakeNow = new Date('2026-12-19T00:05:00.000Z');
    await stats.ensureCurrentDate();
    assert.equal(stats.getSnapshot().localDate, '2026-12-19');
    assert.equal(stats.getSnapshot().summary.editEventCount, 0);
    assert.equal(stats.getSnapshot().streak.currentStreak, 1);

    // Re-hydrate from disk in a fresh StatisticsManager
    const streak2 = new StreakManager({
      initialState: await storage.loadStreakState(),
      goalConfig: { goalPreset: 'custom', customGoal: { minEdits: 5, minChars: 20, minFiles: 1 } }
    });
    const stats2 = new StatisticsManager({
      storageManager: storage,
      streakManager: streak2,
      nowDateFn: () => new Date('2026-12-18T23:59:00.000Z'),
      timeZone: 'UTC'
    });
    await stats2.init();
    assert.equal(stats2.getSnapshot().summary.editEventCount, 5);
    assert.equal(stats2.getSnapshot().streak.currentStreak, 1);

    // Export includes days + streak
    const exported = await storage.exportAllData();
    assert.equal(exported.days.length, 1);
    assert.equal(exported.streak.currentStreak, 1);

    // Clear wipes storage and rotates salt
    await storage.clearAllData({ rotateSalt: true });
    stats2.resetInMemory();
    const salt2 = await storage.getOrCreateLocalSalt();
    assert.notEqual(salt2, salt1);
    assert.equal((await storage.listAllDaySummaries()).length, 0);
    assert.equal(stats2.getSnapshot().streak.currentStreak, 0);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
