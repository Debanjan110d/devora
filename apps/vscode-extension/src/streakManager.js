'use strict';

const GOAL_PRESETS = Object.freeze({
  light: Object.freeze({ minEdits: 15, minChars: 100, minFiles: 1 }),
  standard: Object.freeze({ minEdits: 30, minChars: 250, minFiles: 1 }),
  deep: Object.freeze({ minEdits: 60, minChars: 600, minFiles: 2 })
});

/**
 * Formats a Date into YYYY-MM-DD in the given IANA timezone (or system local).
 * @param {Date} date
 * @param {string} [timeZone]
 * @returns {string}
 */
function formatLocalDate(date, timeZone) {
  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  };
  if (timeZone) {
    options.timeZone = timeZone;
  }
  return new Intl.DateTimeFormat('en-CA', options).format(date);
}

/**
 * Returns YYYY-MM-DD shifted by deltaDays using calendar-safe UTC date math.
 * @param {string} dateStr - YYYY-MM-DD
 * @param {number} deltaDays
 * @returns {string}
 */
function shiftCalendarDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Resolves numeric goal thresholds from preset or custom configuration.
 * @param {object} [config]
 * @param {'light'|'standard'|'deep'|'custom'} [config.goalPreset='standard']
 * @param {{ minEdits?: number, minChars?: number, minFiles?: number }} [config.customGoal]
 * @returns {{ minEdits: number, minChars: number, minFiles: number }}
 */
function resolveGoalThreshold(config = {}) {
  const preset = config.goalPreset || 'standard';
  if (preset !== 'custom' && GOAL_PRESETS[preset]) {
    return { ...GOAL_PRESETS[preset] };
  }
  const custom = config.customGoal || {};
  return {
    minEdits: Math.max(5, Number(custom.minEdits || 30)),
    minChars: Math.max(10, Number(custom.minChars || 250)),
    minFiles: Math.max(1, Number(custom.minFiles || 1))
  };
}

/**
 * Evaluates activity-first daily goal thresholds and consecutive-day streaks.
 */
class StreakManager {
  /**
   * @param {object} [options]
   * @param {{ currentStreak?: number, longestStreak?: number, lastCompletedDate?: string|null, totalQualifyingDays?: number }} [options.initialState]
   * @param {{ goalPreset?: string, customGoal?: object }} [options.goalConfig]
   */
  constructor({ initialState = {}, goalConfig = {} } = {}) {
    this.state = {
      currentStreak: initialState.currentStreak || 0,
      longestStreak: initialState.longestStreak || 0,
      lastCompletedDate: initialState.lastCompletedDate || null,
      totalQualifyingDays: initialState.totalQualifyingDays || 0
    };
    this.threshold = resolveGoalThreshold(goalConfig);
  }

  /**
   * @param {{ goalPreset?: string, customGoal?: object }} goalConfig
   */
  updateGoalConfig(goalConfig) {
    this.threshold = resolveGoalThreshold(goalConfig);
  }

  /**
   * Evaluates whether a day's activity meets the configured threshold.
   * Navigation and general IDE focus alone NEVER qualify.
   * @param {{ editEventCount: number, qualifyingCharacters: number, filesModified: number }} dayStats
   * @returns {{ goalMet: boolean, progressRatio: number, threshold: { minEdits: number, minChars: number, minFiles: number } }}
   */
  evaluateDay(dayStats) {
    const edits = dayStats.editEventCount || 0;
    const chars = dayStats.qualifyingCharacters || 0;
    const files = dayStats.filesModified || 0;

    const { minEdits, minChars, minFiles } = this.threshold;
    const goalMet = edits >= minEdits && chars >= minChars && files >= minFiles;

    const editRatio = Math.min(1, edits / minEdits);
    const charRatio = Math.min(1, chars / minChars);
    const fileRatio = Math.min(1, files / minFiles);
    const progressRatio = Number(((editRatio + charRatio + fileRatio) / 3).toFixed(3));

    return {
      goalMet,
      progressRatio,
      threshold: { ...this.threshold }
    };
  }

  /**
   * Records completion of todayDate if not already recorded, updating streak state.
   * Returns true if streak state changed and needs persistence.
   * @param {string} todayDate - YYYY-MM-DD
   * @returns {boolean}
   */
  recordGoalCompleted(todayDate) {
    if (this.state.lastCompletedDate === todayDate) {
      return false;
    }
    const yesterday = shiftCalendarDate(todayDate, -1);
    if (this.state.lastCompletedDate === yesterday) {
      this.state.currentStreak += 1;
    } else {
      this.state.currentStreak = 1;
    }

    if (this.state.currentStreak > this.state.longestStreak) {
      this.state.longestStreak = this.state.currentStreak;
    }
    this.state.lastCompletedDate = todayDate;
    this.state.totalQualifyingDays += 1;
    return true;
  }

  /**
   * Returns the live streak count as of todayDate (0 if broken prior to yesterday).
   * @param {string} todayDate
   */
  getSnapshot(todayDate) {
    const yesterday = shiftCalendarDate(todayDate, -1);
    const active =
      this.state.lastCompletedDate === todayDate ||
      this.state.lastCompletedDate === yesterday;

    return {
      currentStreak: active ? this.state.currentStreak : 0,
      longestStreak: this.state.longestStreak,
      lastCompletedDate: this.state.lastCompletedDate,
      totalQualifyingDays: this.state.totalQualifyingDays,
      completedToday: this.state.lastCompletedDate === todayDate
    };
  }
}

module.exports = {
  StreakManager,
  GOAL_PRESETS,
  formatLocalDate,
  shiftCalendarDate,
  resolveGoalThreshold
};
