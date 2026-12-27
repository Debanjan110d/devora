'use strict';

const crypto = require('node:crypto');

const ACTIVITY_TYPES = Object.freeze({
  EDITING: 'editing',
  SAVING: 'saving',
  NAVIGATION: 'navigation',
  IDE_FOCUS: 'ide_focus'
});

const DEFAULT_LARGE_PASTE_THRESHOLD = 300;
const DEFAULT_LARGE_PASTE_QUALIFYING_CAP = 30;
const DEFAULT_SESSION_GAP_MS = 15 * 60 * 1000;

/**
 * Classifies VS Code editor events into the 4 Duo Pulse activity categories
 * and calculates local character delta metrics without reading file contents.
 */
class ActivityProcessor {
  /**
   * @param {object} [options]
   * @param {number} [options.largePasteThreshold=300]
   * @param {number} [options.largePasteQualifyingCap=30]
   * @param {number} [options.sessionGapMs=900000]
   * @param {() => number} [options.nowFn]
   */
  constructor(options = {}) {
    this.largePasteThreshold = options.largePasteThreshold ?? DEFAULT_LARGE_PASTE_THRESHOLD;
    this.largePasteQualifyingCap = options.largePasteQualifyingCap ?? DEFAULT_LARGE_PASTE_QUALIFYING_CAP;
    this.sessionGapMs = options.sessionGapMs ?? DEFAULT_SESSION_GAP_MS;
    this.nowFn = options.nowFn || (() => Date.now());

    this.currentSessionId = crypto.randomUUID();
    this.lastActiveTimestampMs = 0;
  }

  /**
   * Rotates optional local sessionId after >15 minutes of inactivity.
   * Used solely to group editing bursts, never to count open-IDE hours.
   * @param {number} nowMs
   * @returns {string}
   */
  resolveSessionId(nowMs) {
    if (this.lastActiveTimestampMs > 0 && nowMs - this.lastActiveTimestampMs > this.sessionGapMs) {
      this.currentSessionId = crypto.randomUUID();
    }
    this.lastActiveTimestampMs = nowMs;
    return this.currentSessionId;
  }

  /**
   * Processes TextDocumentContentChangeEvent entries locally.
   * Returns null when no real text insertion or deletion occurred.
   * @param {object} params
   * @param {{ languageId: string, projectHash: string, fileHash: string|null, localFileKey: string }} params.metadata
   * @param {Array<{ text?: string, rangeLength?: number }>} params.contentChanges
   * @returns {object|null}
   */
  processTextChange({ metadata, contentChanges }) {
    if (!metadata || !Array.isArray(contentChanges) || contentChanges.length === 0) {
      return null;
    }

    let charactersAdded = 0;
    let charactersDeleted = 0;
    let qualifyingCharactersAdded = 0;
    let largePasteEvents = 0;

    for (const change of contentChanges) {
      const added = typeof change.text === 'string' ? change.text.length : 0;
      const deleted = typeof change.rangeLength === 'number' && change.rangeLength > 0
        ? change.rangeLength
        : 0;

      if (added === 0 && deleted === 0) {
        continue;
      }

      charactersAdded += added;
      charactersDeleted += deleted;

      if (added > this.largePasteThreshold) {
        largePasteEvents += 1;
        qualifyingCharactersAdded += this.largePasteQualifyingCap;
      } else {
        qualifyingCharactersAdded += added;
      }
    }

    if (charactersAdded === 0 && charactersDeleted === 0) {
      return null;
    }

    const nowMs = this.nowFn();
    return {
      activityType: ACTIVITY_TYPES.EDITING,
      occurredAt: new Date(nowMs).toISOString(),
      sessionId: this.resolveSessionId(nowMs),
      languageId: metadata.languageId,
      projectHash: metadata.projectHash,
      fileHash: metadata.fileHash,
      localFileKey: metadata.localFileKey,
      charactersAdded,
      charactersDeleted,
      qualifyingCharacters: qualifyingCharactersAdded + charactersDeleted,
      largePasteEvents,
      editEventCount: 1,
      saveEventCount: 0
    };
  }

  /**
   * Processes a file save event.
   * @param {{ languageId: string, projectHash: string, fileHash: string|null, localFileKey: string }} metadata
   * @returns {object|null}
   */
  processSave(metadata) {
    if (!metadata) {
      return null;
    }
    const nowMs = this.nowFn();
    return {
      activityType: ACTIVITY_TYPES.SAVING,
      occurredAt: new Date(nowMs).toISOString(),
      sessionId: this.resolveSessionId(nowMs),
      languageId: metadata.languageId,
      projectHash: metadata.projectHash,
      fileHash: metadata.fileHash,
      localFileKey: metadata.localFileKey,
      charactersAdded: 0,
      charactersDeleted: 0,
      qualifyingCharacters: 0,
      largePasteEvents: 0,
      editEventCount: 0,
      saveEventCount: 1
    };
  }

  /**
   * Processes file-switch or cursor-selection navigation events.
   * Never counts toward edits, modified files, or daily goals.
   * @param {{ languageId: string, projectHash: string, fileHash: string|null, localFileKey: string }} metadata
   * @returns {object|null}
   */
  processNavigation(metadata) {
    if (!metadata) {
      return null;
    }
    const nowMs = this.nowFn();
    return {
      activityType: ACTIVITY_TYPES.NAVIGATION,
      occurredAt: new Date(nowMs).toISOString(),
      sessionId: this.currentSessionId,
      languageId: metadata.languageId,
      projectHash: metadata.projectHash,
      fileHash: metadata.fileHash,
      localFileKey: metadata.localFileKey,
      charactersAdded: 0,
      charactersDeleted: 0,
      qualifyingCharacters: 0,
      largePasteEvents: 0,
      editEventCount: 0,
      saveEventCount: 0
    };
  }

  /**
   * Processes IDE focus/blur transitions.
   * @param {boolean} focused
   * @returns {object}
   */
  processFocusChange(focused) {
    const nowMs = this.nowFn();
    return {
      activityType: ACTIVITY_TYPES.IDE_FOCUS,
      occurredAt: new Date(nowMs).toISOString(),
      focused: Boolean(focused)
    };
  }
}

module.exports = {
  ActivityProcessor,
  ACTIVITY_TYPES,
  DEFAULT_LARGE_PASTE_THRESHOLD,
  DEFAULT_LARGE_PASTE_QUALIFYING_CAP,
  DEFAULT_SESSION_GAP_MS
};
