'use strict';

const vscode = require('vscode');
const { PrivacyManager } = require('./privacyManager');
const { ActivityProcessor } = require('./activityProcessor');
const { StorageManager } = require('./storageManager');
const { StreakManager } = require('./streakManager');
const { StatisticsManager } = require('./statisticsManager');
const { ActivityMonitor } = require('./activityMonitor');
const { SyncManager } = require('./syncManager');
const { StatusBarController } = require('./ui/statusBar');
const { registerCommands } = require('./ui/commands');

const FLUSH_INTERVAL_MS = 60 * 1000;
const SYNC_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Reads Devora extension configuration from VS Code settings.
 */
function readExtensionConfig() {
  const cfg = vscode.workspace.getConfiguration('devora');
  return {
    privacyMode: cfg.get('privacyMode', 'strict'),
    ignorePatterns: cfg.get('ignorePatterns', []),
    goalPreset: cfg.get('goalPreset', 'standard'),
    customGoal: {
      minEdits: cfg.get('customGoal.minEdits', 30),
      minChars: cfg.get('customGoal.minChars', 250),
      minFiles: cfg.get('customGoal.minFiles', 1)
    },
    timeZone: cfg.get('timezone', ''),
    apiUrl: cfg.get('apiUrl', 'https://devora-ochre-five.vercel.app'),
    syncEnabled: cfg.get('syncEnabled', false)
  };
}

let activeStatisticsManager = null;
let activeSyncManager = null;
let activeFlushTimer = null;
let activeSyncTimer = null;

/**
 * Extension entry point.
 * @param {import('vscode').ExtensionContext} context
 */
async function activate(context) {
  const config = readExtensionConfig();

  const storageManager = new StorageManager({
    storageDir: context.globalStorageUri.fsPath,
    secretStorage: context.secrets
  });
  await storageManager.init();

  const localSalt = await storageManager.getOrCreateLocalSalt();
  const [initialStreakState, appState] = await Promise.all([
    storageManager.loadStreakState(),
    storageManager.loadAppState()
  ]);

  const privacyManager = new PrivacyManager({
    localSalt,
    privacyMode: config.privacyMode,
    ignorePatterns: config.ignorePatterns
  });

  const activityProcessor = new ActivityProcessor();

  const streakManager = new StreakManager({
    initialState: initialStreakState,
    goalConfig: {
      goalPreset: config.goalPreset,
      customGoal: config.customGoal
    }
  });

  const syncManager = new SyncManager({
    storageDir: context.globalStorageUri.fsPath,
    secretStorage: context.secrets,
    apiUrl: config.apiUrl,
    syncEnabled: config.syncEnabled,
    timeZone: config.timeZone
  });
  await syncManager.init();
  activeSyncManager = syncManager;

  const statusBar = new StatusBarController(vscode);

  const statisticsManager = new StatisticsManager({
    storageManager,
    streakManager,
    timeZone: config.timeZone,
    onChange: (snapshot) => statusBar.update(snapshot)
  });
  activeStatisticsManager = statisticsManager;

  await statisticsManager.init();

  let paused = Boolean(appState.paused);
  statusBar.setPaused(paused);

  const activityMonitor = new ActivityMonitor({
    vscodeApi: vscode,
    privacyManager,
    activityProcessor,
    onActivity: (event) => {
      syncManager.recordForSync(event);
      statisticsManager.recordEvent(event).catch(() => {});
      if (event.activityType === 'saving' && syncManager.syncEnabled) {
        syncManager.flush().catch(() => {});
      }
    },
    onFocusChange: (focused) => {
      if (!focused) {
        statisticsManager.flush().catch(() => {});
        if (syncManager.syncEnabled) {
          syncManager.flush().catch(() => {});
        }
      }
    }
  });

  activityMonitor.setPaused(paused);
  activityMonitor.start();

  const setPaused = async (nextPaused) => {
    paused = Boolean(nextPaused);
    activityMonitor.setPaused(paused);
    statusBar.setPaused(paused);
    await storageManager.saveAppState({ paused });
    if (paused) {
      await statisticsManager.flush();
    }
  };

  // Handle vscode://DebanjanDutta.devora-vscode/auth?token=dv_live_...&apiUrl=...
  const uriHandler = vscode.window.registerUriHandler({
    async handleUri(uri) {
      if (uri.path !== '/auth') {
        return;
      }
      const params = new URLSearchParams(uri.query);
      const token = params.get('token');
      const apiUrl = params.get('apiUrl');
      if (!token || !token.startsWith('dv_live_')) {
        vscode.window.showErrorMessage('Devora: Invalid pairing callback token.');
        return;
      }
      if (apiUrl) {
        await vscode.workspace.getConfiguration('devora').update('apiUrl', apiUrl, true);
        syncManager.updateConfig({ apiUrl });
      }
      await syncManager.setToken(token);
      await vscode.workspace.getConfiguration('devora').update('syncEnabled', true, true);
      await syncManager.flush({ force: true });
      vscode.window.showInformationMessage('Devora: VS Code connected via web onboarding!');
    }
  });

  const commandDisposables = registerCommands({
    vscodeApi: vscode,
    statisticsManager,
    storageManager,
    privacyManager,
    syncManager,
    isPaused: () => paused,
    setPaused
  });

  const configDisposable = vscode.workspace.onDidChangeConfiguration(async (e) => {
    if (!e.affectsConfiguration('devora')) {
      return;
    }
    const updated = readExtensionConfig();
    privacyManager.updateConfig({
      privacyMode: updated.privacyMode,
      ignorePatterns: updated.ignorePatterns
    });
    streakManager.updateGoalConfig({
      goalPreset: updated.goalPreset,
      customGoal: updated.customGoal
    });
    syncManager.updateConfig({
      apiUrl: updated.apiUrl,
      syncEnabled: updated.syncEnabled,
      timeZone: updated.timeZone
    });
    await statisticsManager.setTimeZone(updated.timeZone);
  });

  activeFlushTimer = setInterval(() => {
    statisticsManager.flush().catch(() => {});
  }, FLUSH_INTERVAL_MS);

  activeSyncTimer = setInterval(() => {
    if (syncManager.syncEnabled) {
      syncManager.flush().catch(() => {});
    }
  }, SYNC_INTERVAL_MS);

  context.subscriptions.push(
    statusBar,
    activityMonitor,
    configDisposable,
    uriHandler,
    ...commandDisposables,
    {
      dispose: () => {
        if (activeFlushTimer) {
          clearInterval(activeFlushTimer);
          activeFlushTimer = null;
        }
        if (activeSyncTimer) {
          clearInterval(activeSyncTimer);
          activeSyncTimer = null;
        }
      }
    }
  );
}

async function deactivate() {
  if (activeFlushTimer) {
    clearInterval(activeFlushTimer);
    activeFlushTimer = null;
  }
  if (activeSyncTimer) {
    clearInterval(activeSyncTimer);
    activeSyncTimer = null;
  }
  if (activeStatisticsManager) {
    await activeStatisticsManager.flush();
    activeStatisticsManager = null;
  }
  if (activeSyncManager) {
    await activeSyncManager.commitBucketsToQueue();
    activeSyncManager = null;
  }
}

module.exports = {
  activate,
  deactivate
};
