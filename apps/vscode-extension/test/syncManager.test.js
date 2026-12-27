'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { SyncManager } = require('../src/syncManager');

function createSecretStore() {
  const map = new Map();
  return {
    get: async (k) => map.get(k),
    store: async (k, v) => { map.set(k, v); },
    delete: async (k) => { map.delete(k); }
  };
}

test('SyncManager stays idle when opt-in syncEnabled is false, queues offline, and flushes allowlisted batches', async () => {
  const tmpDir = path.join('D:\\tmp\\duopulse-tests', crypto.randomUUID());
  await fs.mkdir(tmpDir, { recursive: true });

  try {
    const secrets = createSecretStore();
    const sentPayloads = [];
    let shouldFail = true;

    const fakeFetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      if (shouldFail) {
        return { ok: false, status: 503 };
      }
      sentPayloads.push(body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          accepted: body.events.length,
          duplicates: 0,
          snapshot: { currentStreak: 1 }
        })
      };
    };

    const sync = new SyncManager({
      storageDir: tmpDir,
      secretStorage: secrets,
      syncEnabled: false,
      fetchFn: fakeFetch,
      nowDateFn: () => new Date('2026-12-18T12:00:00.000Z'),
      timeZone: 'UTC'
    });
    await sync.init();

    // 1. Disabled by default -> nothing queued or sent
    sync.recordForSync({
      activityType: 'editing',
      languageId: 'rust',
      projectHash: 'a'.repeat(64),
      fileHash: null,
      localFileKey: 'secret-local-only-key',
      charactersAdded: 40,
      charactersDeleted: 5,
      qualifyingCharacters: 45,
      editEventCount: 3
    });
    const resDisabled = await sync.flush();
    assert.equal(resDisabled.skipped, 'disabled');
    assert.equal(sentPayloads.length, 0);

    // 2. Opt-in with token -> buckets accumulate & persist offline during 503
    await sync.setToken('dp_live_test123');
    sync.recordForSync({
      activityType: 'editing',
      languageId: 'rust',
      projectHash: 'a'.repeat(64),
      fileHash: null,
      localFileKey: 'file-1',
      charactersAdded: 120,
      charactersDeleted: 10,
      qualifyingCharacters: 130,
      editEventCount: 10
    });
    sync.recordForSync({
      activityType: 'editing',
      languageId: 'rust',
      projectHash: 'a'.repeat(64),
      fileHash: null,
      localFileKey: 'file-2',
      charactersAdded: 80,
      charactersDeleted: 5,
      qualifyingCharacters: 85,
      editEventCount: 6
    });

    const resFail = await sync.flush();
    assert.equal(resFail.retryScheduled, true);
    assert.equal(resFail.remaining, 1); // merged into 1 compact summary bucket!

    // Reload from disk to confirm offline queue durability
    const syncReloaded = new SyncManager({
      storageDir: tmpDir,
      secretStorage: secrets,
      syncEnabled: true,
      fetchFn: fakeFetch,
      nowDateFn: () => new Date('2026-12-18T12:01:00.000Z'),
      timeZone: 'UTC'
    });
    await syncReloaded.init();

    // 3. Server recovers -> flush succeeds with strict payload (no localFileKey)
    shouldFail = false;
    const resOk = await syncReloaded.flush({ force: true });
    assert.equal(resOk.synced, 1);
    assert.equal(resOk.remaining, 0);
    assert.equal(sentPayloads.length, 1);

    const evt = sentPayloads[0].events[0];
    assert.equal(evt.editEventCount, 16);
    assert.equal(evt.filesModified, 2);
    assert.equal(evt.fileHash, null);
    assert.equal('localFileKey' in evt, false);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
