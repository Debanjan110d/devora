'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { PrivacyManager } = require('../src/privacyManager');
const { ActivityProcessor } = require('../src/activityProcessor');
const { ActivityMonitor } = require('../src/activityMonitor');
const { StorageManager } = require('../src/storageManager');
const { StreakManager } = require('../src/streakManager');
const { StatisticsManager } = require('../src/statisticsManager');
const { StatusBarController } = require('../src/ui/statusBar');

function createMockVscode() {
  const listeners = {
    textChange: [],
    save: [],
    activeEditor: [],
    selection: [],
    windowState: []
  };

  const statusBarItem = {
    text: '',
    tooltip: '',
    command: '',
    visible: false,
    show() {
      this.visible = true;
    },
    dispose() {
      this.visible = false;
    }
  };

  const vscodeApi = {
    StatusBarAlignment: { Left: 1, Right: 2 },
    MarkdownString: class MarkdownString {
      constructor(value) {
        this.value = value;
      }
    },
    window: {
      state: { focused: true },
      activeTextEditor: null,
      createStatusBarItem: () => statusBarItem,
      onDidChangeActiveTextEditor: (cb) => {
        listeners.activeEditor.push(cb);
        return { dispose() {} };
      },
      onDidChangeTextEditorSelection: (cb) => {
        listeners.selection.push(cb);
        return { dispose() {} };
      },
      onDidChangeWindowState: (cb) => {
        listeners.windowState.push(cb);
        return { dispose() {} };
      }
    },
    workspace: {
      workspaceFolders: [{ name: 'duo-pulse', uri: { fsPath: 'D:\\projects\\duo-pulse' } }],
      getWorkspaceFolder: () => ({ name: 'duo-pulse', uri: { fsPath: 'D:\\projects\\duo-pulse' } }),
      onDidChangeTextDocument: (cb) => {
        listeners.textChange.push(cb);
        return { dispose() {} };
      },
      onDidSaveTextDocument: (cb) => {
        listeners.save.push(cb);
        return { dispose() {} };
      }
    }
  };

  return { vscodeApi, listeners, statusBarItem };
}

test('ActivityMonitor never calls document.getText(), respects pause/sensitive filter, and updates StatusBar', async () => {
  const tmpDir = path.join('D:\\tmp\\duopulse-tests', crypto.randomUUID());
  await fs.mkdir(tmpDir, { recursive: true });

  try {
    const { vscodeApi, listeners, statusBarItem } = createMockVscode();
    const secrets = new Map();
    const storage = new StorageManager({
      storageDir: tmpDir,
      secretStorage: {
        get: async (k) => secrets.get(k),
        store: async (k, v) => { secrets.set(k, v); },
        delete: async (k) => { secrets.delete(k); }
      }
    });
    await storage.init();
    const salt = await storage.getOrCreateLocalSalt();

    const privacy = new PrivacyManager({ localSalt: salt, privacyMode: 'strict' });
    const processor = new ActivityProcessor();
    const streak = new StreakManager({ goalConfig: { goalPreset: 'custom', customGoal: { minEdits: 5, minChars: 10, minFiles: 1 } } });
    const statusBar = new StatusBarController(vscodeApi);

    const pending = [];
    const stats = new StatisticsManager({
      storageManager: storage,
      streakManager: streak,
      onChange: (snap) => statusBar.update(snap)
    });
    await stats.init();

    const monitor = new ActivityMonitor({
      vscodeApi,
      privacyManager: privacy,
      activityProcessor: processor,
      onActivity: (evt) => {
        pending.push(stats.recordEvent(evt));
      }
    });
    monitor.start();

    const createPoisonedDoc = (fsPath, languageId) => ({
      uri: { scheme: 'file', fsPath },
      languageId,
      getText() {
        throw new Error('SECURITY VIOLATION: document.getText() must never be called!');
      }
    });

    // 1. Sensitive .env file edit must be dropped
    for (const cb of listeners.textChange) {
      cb({
        document: createPoisonedDoc('D:\\projects\\duo-pulse\\.env', 'dotenv'),
        contentChanges: [{ text: 'API_KEY=12345', rangeLength: 0 }]
      });
    }
    await Promise.all(pending.splice(0));
    assert.equal(stats.getSnapshot().summary.editEventCount, 0);

    // 2. Cursor movement alone does not complete goal
    for (const cb of listeners.selection) {
      cb({
        textEditor: {
          document: createPoisonedDoc('D:\\projects\\duo-pulse\\src\\app.js', 'javascript')
        }
      });
    }
    await Promise.all(pending.splice(0));
    assert.equal(stats.getSnapshot().summary.goalMet, false);
    assert.equal(stats.getSnapshot().summary.navigationEvents, 1);

    // 3. Paused state ignores edits
    monitor.setPaused(true);
    statusBar.setPaused(true);
    for (const cb of listeners.textChange) {
      cb({
        document: createPoisonedDoc('D:\\projects\\duo-pulse\\src\\app.js', 'javascript'),
        contentChanges: [{ text: 'ignored', rangeLength: 0 }]
      });
    }
    await Promise.all(pending.splice(0));
    assert.equal(stats.getSnapshot().summary.editEventCount, 0);
    assert.match(statusBarItem.text, /Paused/);

    // 4. Resume and make 5 edits -> completes goal & updates status bar
    monitor.setPaused(false);
    statusBar.setPaused(false);
    for (let i = 0; i < 5; i += 1) {
      for (const cb of listeners.textChange) {
        cb({
          document: createPoisonedDoc('D:\\projects\\duo-pulse\\src\\app.js', 'javascript'),
          contentChanges: [{ text: 'let a = 1;', rangeLength: 0 }]
        });
      }
    }
    await Promise.all(pending.splice(0));
    assert.equal(stats.getSnapshot().summary.goalMet, true);
    assert.match(statusBarItem.text, /5 edits · 1d/);

    monitor.dispose();
    statusBar.dispose();
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
