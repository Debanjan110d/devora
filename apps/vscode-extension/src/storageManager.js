'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const SALT_SECRET_KEY = 'duopulse.localSalt';

/**
 * Persists local Duo Pulse daily statistics, streak state, and secret salt.
 * Uses VS Code globalStorageUri for non-sensitive JSON summaries and
 * SecretStorage for the local HMAC salt (and future Stage 2 API tokens).
 */
class StorageManager {
  /**
   * @param {object} options
   * @param {string} options.storageDir - Absolute directory from context.globalStorageUri.fsPath
   * @param {{ get: (k: string) => Promise<string|undefined>, store: (k: string, v: string) => Promise<void>, delete: (k: string) => Promise<void> }} options.secretStorage
   */
  constructor({ storageDir, secretStorage }) {
    if (!storageDir) {
      throw new Error('StorageManager requires storageDir.');
    }
    this.storageDir = storageDir;
    this.daysDir = path.join(storageDir, 'days');
    this.streakPath = path.join(storageDir, 'streak.json');
    this.statePath = path.join(storageDir, 'state.json');
    this.secretStorage = secretStorage;
    this.writeQueue = Promise.resolve();
  }

  /**
   * Ensures storage directories exist.
   */
  async init() {
    await fs.mkdir(this.daysDir, { recursive: true });
  }

  /**
   * Retrieves or generates a 256-bit local salt stored in OS SecretStorage.
   * @returns {Promise<string>}
   */
  async getOrCreateLocalSalt() {
    const existing = await this.secretStorage.get(SALT_SECRET_KEY);
    if (existing) {
      return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await this.secretStorage.store(SALT_SECRET_KEY, generated);
    return generated;
  }

  /**
   * Serializes file writes to avoid race conditions across rapid save/blur flushes.
   * @param {() => Promise<void>} task
   * @returns {Promise<void>}
   */
  enqueueWrite(task) {
    this.writeQueue = this.writeQueue.then(task, task);
    return this.writeQueue;
  }

  /**
   * Reads a JSON file or returns fallback if missing/corrupt.
   * @template T
   * @param {string} filePath
   * @param {T} fallback
   * @returns {Promise<T>}
   */
  async readJson(filePath, fallback) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return fallback;
      }
      return fallback;
    }
  }

  /**
   * Writes JSON atomically via temp file + rename.
   * @param {string} filePath
   * @param {unknown} data
   */
  async writeJsonAtomic(filePath, data) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpPath, filePath);
  }

  /**
   * @param {string} localDate - YYYY-MM-DD
   */
  dayFilePath(localDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
      throw new Error(`Invalid localDate format: ${localDate}`);
    }
    return path.join(this.daysDir, `${localDate}.json`);
  }

  /**
   * Loads a stored daily summary or returns null.
   * @param {string} localDate
   */
  async loadDaySummary(localDate) {
    return this.readJson(this.dayFilePath(localDate), null);
  }

  /**
   * Persists a daily summary.
   * @param {string} localDate
   * @param {object} summary
   */
  async saveDaySummary(localDate, summary) {
    const target = this.dayFilePath(localDate);
    return this.enqueueWrite(() => this.writeJsonAtomic(target, summary));
  }

  /**
   * Loads persisted streak state.
   */
  async loadStreakState() {
    return this.readJson(this.streakPath, {
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedDate: null,
      totalQualifyingDays: 0
    });
  }

  /**
   * Persists streak state.
   * @param {object} streakState
   */
  async saveStreakState(streakState) {
    return this.enqueueWrite(() => this.writeJsonAtomic(this.streakPath, streakState));
  }

  /**
   * Loads local UI/extension state (such as paused flag).
   */
  async loadAppState() {
    return this.readJson(this.statePath, { paused: false });
  }

  /**
   * Persists local UI/extension state.
   * @param {object} appState
   */
  async saveAppState(appState) {
    return this.enqueueWrite(() => this.writeJsonAtomic(this.statePath, appState));
  }

  /**
   * Lists all stored day summaries sorted ascending by date.
   * @returns {Promise<object[]>}
   */
  async listAllDaySummaries() {
    try {
      const files = await fs.readdir(this.daysDir);
      const jsonFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
      const results = [];
      for (const file of jsonFiles) {
        const day = await this.readJson(path.join(this.daysDir, file), null);
        if (day) {
          results.push(day);
        }
      }
      return results;
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  /**
   * Exports all local Duo Pulse data for user inspection/portability.
   */
  async exportAllData() {
    await this.writeQueue;
    const [streak, appState, days] = await Promise.all([
      this.loadStreakState(),
      this.loadAppState(),
      this.listAllDaySummaries()
    ]);
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      streak,
      appState,
      days
    };
  }

  /**
   * Deletes all local activity summaries, streak state, and app state.
   * Optionally rotates local salt so future pseudonymous hashes cannot link to cleared history.
   * @param {{ rotateSalt?: boolean }} [options]
   */
  async clearAllData({ rotateSalt = true } = {}) {
    await this.enqueueWrite(async () => {
      await fs.rm(this.daysDir, { recursive: true, force: true });
      await fs.rm(this.streakPath, { force: true });
      await fs.rm(this.statePath, { force: true });
      await fs.mkdir(this.daysDir, { recursive: true });
      if (rotateSalt) {
        await this.secretStorage.delete(SALT_SECRET_KEY);
      }
    });
  }
}

module.exports = {
  StorageManager,
  SALT_SECRET_KEY
};
