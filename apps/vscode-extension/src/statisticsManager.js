'use strict';

const { ACTIVITY_TYPES } = require('./activityProcessor');
const { formatLocalDate } = require('./streakManager');

/**
 * Creates a clean empty daily summary structure.
 * @param {string} localDate
 */
function createEmptyDaySummary(localDate) {
  return {
    localDate,
    charactersAdded: 0,
    charactersDeleted: 0,
    qualifyingCharacters: 0,
    largePasteEvents: 0,
    editEventCount: 0,
    saveEventCount: 0,
    navigationEvents: 0,
    filesModified: 0,
    modifiedFileKeys: [],
    languages: {},
    goalMet: false,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Aggregates processed activity events into daily & per-language statistics,
 * coordinates local persistence, and evaluates streaks via StreakManager.
 */
class StatisticsManager {
  /**
   * @param {object} deps
   * @param {import('./storageManager').StorageManager} deps.storageManager
   * @param {import('./streakManager').StreakManager} deps.streakManager
   * @param {() => Date} [deps.nowDateFn]
   * @param {string} [deps.timeZone]
   * @param {(snapshot: object) => void} [deps.onChange]
   */
  constructor({ storageManager, streakManager, nowDateFn, timeZone = '', onChange }) {
    this.storageManager = storageManager;
    this.streakManager = streakManager;
    this.nowDateFn = nowDateFn || (() => new Date());
    this.timeZone = timeZone || undefined;
    this.onChange = onChange || (() => {});

    this.currentDate = formatLocalDate(this.nowDateFn(), this.timeZone);
    this.todaySummary = createEmptyDaySummary(this.currentDate);
    this.modifiedFileSet = new Set();
    this.languageFileSets = new Map();
    this.dirty = false;
  }

  /**
   * Loads persisted summary for today and initializes in-memory sets.
   */
  async init() {
    this.currentDate = formatLocalDate(this.nowDateFn(), this.timeZone);
    const stored = await this.storageManager.loadDaySummary(this.currentDate);
    if (stored) {
      this.hydrateDaySummary(stored);
    } else {
      this.todaySummary = createEmptyDaySummary(this.currentDate);
      this.modifiedFileSet = new Set();
      this.languageFileSets = new Map();
    }
    this.emitChange();
  }

  /**
   * @param {object} stored
   */
  hydrateDaySummary(stored) {
    this.todaySummary = {
      ...createEmptyDaySummary(stored.localDate),
      ...stored
    };
    this.modifiedFileSet = new Set(stored.modifiedFileKeys || []);
    this.languageFileSets = new Map();
    for (const [lang, stats] of Object.entries(this.todaySummary.languages || {})) {
      this.languageFileSets.set(lang, new Set(stats.modifiedFileKeys || []));
    }
  }

  /**
   * Updates timezone and ensures calendar day rollover is checked.
   * @param {string} timeZone
   */
  async setTimeZone(timeZone) {
    this.timeZone = timeZone || undefined;
    await this.ensureCurrentDate();
    this.emitChange();
  }

  /**
   * Handles midnight / timezone date rollovers cleanly without losing yesterday's data.
   */
  async ensureCurrentDate() {
    const actualDate = formatLocalDate(this.nowDateFn(), this.timeZone);
    if (actualDate === this.currentDate) {
      return;
    }
    if (this.dirty) {
      await this.flush();
    }
    this.currentDate = actualDate;
    const stored = await this.storageManager.loadDaySummary(actualDate);
    if (stored) {
      this.hydrateDaySummary(stored);
    } else {
      this.todaySummary = createEmptyDaySummary(actualDate);
      this.modifiedFileSet = new Set();
      this.languageFileSets = new Map();
    }
  }

  /**
   * Records a processed activity event into daily and language summaries.
   * @param {object} event
   */
  async recordEvent(event) {
    if (!event) {
      return;
    }
    await this.ensureCurrentDate();

    const lang = event.languageId || 'plaintext';
    if (!this.todaySummary.languages[lang]) {
      this.todaySummary.languages[lang] = {
        charactersAdded: 0,
        charactersDeleted: 0,
        editEventCount: 0,
        saveEventCount: 0,
        navigationEvents: 0,
        filesModified: 0,
        modifiedFileKeys: []
      };
      this.languageFileSets.set(lang, new Set());
    }

    const langEntry = this.todaySummary.languages[lang];

    if (event.activityType === ACTIVITY_TYPES.EDITING) {
      this.todaySummary.charactersAdded += event.charactersAdded;
      this.todaySummary.charactersDeleted += event.charactersDeleted;
      this.todaySummary.qualifyingCharacters += event.qualifyingCharacters;
      this.todaySummary.largePasteEvents += event.largePasteEvents;
      this.todaySummary.editEventCount += event.editEventCount;

      langEntry.charactersAdded += event.charactersAdded;
      langEntry.charactersDeleted += event.charactersDeleted;
      langEntry.editEventCount += event.editEventCount;

      if (event.localFileKey) {
        this.modifiedFileSet.add(event.localFileKey);
        this.todaySummary.modifiedFileKeys = Array.from(this.modifiedFileSet);
        this.todaySummary.filesModified = this.modifiedFileSet.size;

        const langFiles = this.languageFileSets.get(lang);
        langFiles.add(event.localFileKey);
        langEntry.modifiedFileKeys = Array.from(langFiles);
        langEntry.filesModified = langFiles.size;
      }
    } else if (event.activityType === ACTIVITY_TYPES.SAVING) {
      this.todaySummary.saveEventCount += event.saveEventCount;
      langEntry.saveEventCount += event.saveEventCount;
    } else if (event.activityType === ACTIVITY_TYPES.NAVIGATION) {
      this.todaySummary.navigationEvents += 1;
      langEntry.navigationEvents += 1;
    }

    this.todaySummary.updatedAt = this.nowDateFn().toISOString();
    this.dirty = true;

    // Evaluate daily coding goal & streak
    const evaluation = this.streakManager.evaluateDay(this.todaySummary);
    this.todaySummary.goalMet = evaluation.goalMet;

    if (evaluation.goalMet) {
      const streakChanged = this.streakManager.recordGoalCompleted(this.currentDate);
      if (streakChanged) {
        await this.storageManager.saveStreakState(this.streakManager.state);
      }
    }

    if (event.activityType === ACTIVITY_TYPES.SAVING) {
      await this.flush();
    }

    this.emitChange();
  }

  /**
   * Flushes dirty today summary to persistent disk storage.
   */
  async flush() {
    if (!this.dirty) {
      return;
    }
    this.dirty = false;
    await this.storageManager.saveDaySummary(this.currentDate, this.todaySummary);
  }

  /**
   * Resets in-memory state after user clears local data.
   */
  resetInMemory() {
    this.currentDate = formatLocalDate(this.nowDateFn(), this.timeZone);
    this.todaySummary = createEmptyDaySummary(this.currentDate);
    this.modifiedFileSet = new Set();
    this.languageFileSets = new Map();
    this.streakManager.state = {
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedDate: null,
      totalQualifyingDays: 0
    };
    this.dirty = false;
    this.emitChange();
  }

  /**
   * Returns a read-only UI snapshot combining today's stats, goal progress, and streak.
   */
  getSnapshot() {
    const evaluation = this.streakManager.evaluateDay(this.todaySummary);
    const streak = this.streakManager.getSnapshot(this.currentDate);
    return {
      localDate: this.currentDate,
      summary: {
        charactersAdded: this.todaySummary.charactersAdded,
        charactersDeleted: this.todaySummary.charactersDeleted,
        qualifyingCharacters: this.todaySummary.qualifyingCharacters,
        largePasteEvents: this.todaySummary.largePasteEvents,
        editEventCount: this.todaySummary.editEventCount,
        saveEventCount: this.todaySummary.saveEventCount,
        navigationEvents: this.todaySummary.navigationEvents,
        filesModified: this.todaySummary.filesModified,
        languages: Object.fromEntries(
          Object.entries(this.todaySummary.languages).map(([lang, s]) => [
            lang,
            {
              charactersAdded: s.charactersAdded,
              charactersDeleted: s.charactersDeleted,
              editEventCount: s.editEventCount,
              saveEventCount: s.saveEventCount,
              filesModified: s.filesModified
            }
          ])
        ),
        goalMet: evaluation.goalMet
      },
      goal: evaluation,
      streak
    };
  }

  emitChange() {
    this.onChange(this.getSnapshot());
  }
}

module.exports = {
  StatisticsManager,
  createEmptyDaySummary
};
