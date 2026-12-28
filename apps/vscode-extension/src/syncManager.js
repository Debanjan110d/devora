'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { formatLocalDate } = require('./streakManager');

const API_TOKEN_SECRET_KEY = 'devora.apiToken';
const MAX_QUEUE_SIZE = 2000;
const MAX_BATCH_SIZE = 50;

/**
 * Manages opt-in activity synchronization and bounded offline queueing.
 * Aggregates local events into compact summary buckets before persistence
 * and transmits only allowlisted pseudonymous metadata.
 */
class SyncManager {
  /**
   * @param {object} deps
   * @param {string} deps.storageDir
   * @param {{ get: (k: string) => Promise<string|undefined>, store: (k: string, v: string) => Promise<void>, delete: (k: string) => Promise<void> }} deps.secretStorage
   * @param {string} [deps.apiUrl='https://devora-ochre-five.vercel.app']
   * @param {boolean} [deps.syncEnabled=false]
   * @param {string} [deps.timeZone='']
   * @param {typeof fetch} [deps.fetchFn]
   * @param {() => Date} [deps.nowDateFn]
   */
  constructor({
    storageDir,
    secretStorage,
    apiUrl = 'https://devora-ochre-five.vercel.app',
    syncEnabled = false,
    timeZone = '',
    fetchFn,
    nowDateFn
  }) {
    this.queuePath = path.join(storageDir, 'sync-queue.json');
    this.secretStorage = secretStorage;
    this.apiUrl = String(apiUrl || 'https://devora-ochre-five.vercel.app').replace(/\/+$/, '');
    this.syncEnabled = Boolean(syncEnabled);
    this.timeZone = timeZone || undefined;
    this.fetchFn = fetchFn || globalThis.fetch;
    this.nowDateFn = nowDateFn || (() => new Date());

    this.pendingBuckets = new Map();
    this.bucketFileSets = new Map();
    this.queue = [];
    this.backoffMs = 0;
    this.nextRetryAtMs = 0;
    this.flushing = false;
  }

  async init() {
    const loaded = await this.readQueueFile();
    if (Array.isArray(loaded)) {
      this.queue = loaded.slice(-MAX_QUEUE_SIZE);
    }
  }

  /**
   * @param {{ apiUrl?: string, syncEnabled?: boolean, timeZone?: string }} cfg
   */
  updateConfig(cfg) {
    if (cfg.apiUrl !== undefined) {
      this.apiUrl = String(cfg.apiUrl || 'https://devora-ochre-five.vercel.app').replace(/\/+$/, '');
    }
    if (cfg.syncEnabled !== undefined) {
      this.syncEnabled = Boolean(cfg.syncEnabled);
    }
    if (cfg.timeZone !== undefined) {
      this.timeZone = cfg.timeZone || undefined;
    }
  }

  async getToken() {
    return this.secretStorage.get(API_TOKEN_SECRET_KEY);
  }

  async setToken(token) {
    await this.secretStorage.store(API_TOKEN_SECRET_KEY, token);
    this.syncEnabled = true;
    this.backoffMs = 0;
    this.nextRetryAtMs = 0;
  }

  async clearToken() {
    await this.secretStorage.delete(API_TOKEN_SECRET_KEY);
    this.syncEnabled = false;
  }

  async isConnected() {
    if (!this.syncEnabled) {
      return false;
    }
    const tok = await this.getToken();
    return Boolean(tok);
  }

  /**
   * Buffers a processed event into an in-memory compact summary bucket.
   * No-op when opt-in sync is disabled.
   * @param {object} event
   */
  recordForSync(event) {
    if (!this.syncEnabled || !event || event.activityType === 'ide_focus') {
      return;
    }

    const now = this.nowDateFn();
    const localDate = formatLocalDate(now, this.timeZone);
    const key = [
      localDate,
      event.languageId,
      event.projectHash,
      event.fileHash || 'strict',
      event.activityType,
      event.sessionId || 'none'
    ].join('|');

    let bucket = this.pendingBuckets.get(key);
    if (!bucket) {
      bucket = {
        eventId: crypto.randomUUID(),
        occurredAt: event.occurredAt || now.toISOString(),
        localDate,
        editor: 'vscode',
        languageId: event.languageId,
        projectHash: event.projectHash,
        fileHash: event.fileHash ?? null,
        activityType: event.activityType,
        charactersAdded: 0,
        charactersDeleted: 0,
        qualifyingCharacters: 0,
        filesModified: 0,
        editEventCount: 0,
        saveEventCount: 0,
        sessionId: event.sessionId || null
      };
      this.pendingBuckets.set(key, bucket);
      this.bucketFileSets.set(key, new Set());
    }

    bucket.occurredAt = event.occurredAt || now.toISOString();
    bucket.charactersAdded += event.charactersAdded || 0;
    bucket.charactersDeleted += event.charactersDeleted || 0;
    bucket.qualifyingCharacters += event.qualifyingCharacters || 0;
    bucket.editEventCount += event.editEventCount || 0;
    bucket.saveEventCount += event.saveEventCount || 0;

    if (event.activityType === 'editing' && event.localFileKey) {
      const files = this.bucketFileSets.get(key);
      files.add(event.localFileKey);
      bucket.filesModified = files.size;
    }
  }

  /**
   * Moves in-memory summary buckets into the persistent offline queue.
   */
  async commitBucketsToQueue() {
    if (this.pendingBuckets.size === 0) {
      return 0;
    }
    const items = Array.from(this.pendingBuckets.values());
    this.pendingBuckets.clear();
    this.bucketFileSets.clear();

    this.queue.push(...items);
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue = this.queue.slice(this.queue.length - MAX_QUEUE_SIZE);
    }
    await this.writeQueueFile();
    return items.length;
  }

  /**
   * Flushes queued activity summaries to POST /v1/activity/sync.
   * @param {{ force?: boolean }} [options]
   */
  async flush({ force = false } = {}) {
    if (this.flushing) {
      return { synced: 0, skipped: 'busy' };
    }
    if (!this.syncEnabled) {
      return { synced: 0, skipped: 'disabled' };
    }
    const token = await this.getToken();
    if (!token) {
      return { synced: 0, skipped: 'no-token' };
    }

    await this.commitBucketsToQueue();
    if (this.queue.length === 0) {
      return { synced: 0, remaining: 0 };
    }

    const nowMs = this.nowDateFn().getTime();
    if (!force && nowMs < this.nextRetryAtMs) {
      return { synced: 0, remaining: this.queue.length, skipped: 'backoff' };
    }

    this.flushing = true;
    let totalSynced = 0;
    let lastSnapshot = null;

    try {
      while (this.queue.length > 0) {
        const batch = this.queue.slice(0, MAX_BATCH_SIZE);
        const res = await this.fetchFn(`${this.apiUrl}/v1/activity/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            clientSchemaVersion: 1,
            events: batch
          })
        });

        if (res.ok) {
          const data = await res.json();
          lastSnapshot = data?.snapshot || null;
          this.queue.splice(0, batch.length);
          await this.writeQueueFile();
          totalSynced += batch.length;
          this.backoffMs = 0;
          this.nextRetryAtMs = 0;
        } else if (res.status === 400 || res.status === 422) {
          // Drop malformed batch without blocking future activity
          this.queue.splice(0, batch.length);
          await this.writeQueueFile();
        } else if (res.status === 401 || res.status === 403) {
          return { synced: totalSynced, remaining: this.queue.length, authError: true };
        } else {
          this.scheduleBackoff(nowMs);
          return { synced: totalSynced, remaining: this.queue.length, retryScheduled: true };
        }
      }
      return { synced: totalSynced, remaining: 0, snapshot: lastSnapshot };
    } catch {
      this.scheduleBackoff(nowMs);
      return { synced: totalSynced, remaining: this.queue.length, retryScheduled: true };
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Fetches friends summary when connected (Stage 4 optional IDE view).
   */
  async fetchFriends() {
    const token = await this.getToken();
    if (!token) {
      throw new Error('Account not connected.');
    }
    const res = await this.fetchFn(`${this.apiUrl}/v1/friends`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch friends (${res.status})`);
    }
    return res.json();
  }

  async clearQueue() {
    this.pendingBuckets.clear();
    this.bucketFileSets.clear();
    this.queue = [];
    await fs.rm(this.queuePath, { force: true });
  }

  scheduleBackoff(nowMs) {
    this.backoffMs = this.backoffMs === 0 ? 15_000 : Math.min(this.backoffMs * 2, 15 * 60_000);
    this.nextRetryAtMs = nowMs + this.backoffMs;
  }

  async readQueueFile() {
    try {
      const raw = await fs.readFile(this.queuePath, 'utf8');
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  async writeQueueFile() {
    await fs.mkdir(path.dirname(this.queuePath), { recursive: true });
    const tmp = `${this.queuePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.queue), 'utf8');
    await fs.rename(tmp, this.queuePath);
  }
}

module.exports = {
  SyncManager,
  API_TOKEN_SECRET_KEY,
  MAX_QUEUE_SIZE,
  MAX_BATCH_SIZE
};
