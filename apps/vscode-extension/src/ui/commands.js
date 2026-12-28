'use strict';

/**
 * Registers all Devora VS Code commands.
 * @param {object} deps
 * @param {typeof import('vscode')} deps.vscodeApi
 * @param {import('../statisticsManager').StatisticsManager} deps.statisticsManager
 * @param {import('../storageManager').StorageManager} deps.storageManager
 * @param {import('../privacyManager').PrivacyManager} [deps.privacyManager]
 * @param {import('../syncManager').SyncManager} [deps.syncManager]
 * @param {() => boolean} deps.isPaused
 * @param {(paused: boolean) => Promise<void>} deps.setPaused
 * @returns {import('vscode').Disposable[]}
 */
function registerCommands({ vscodeApi, statisticsManager, storageManager, privacyManager, syncManager, isPaused, setPaused }) {
  const showSummaryCmd = vscodeApi.commands.registerCommand('devora.showTodaySummary', async () => {
    const snap = statisticsManager.getSnapshot();
    const { summary, goal, streak } = snap;
    const paused = isPaused();

    const items = [
      {
        label: goal.goalMet ? '$(pass-filled) Daily Goal Completed' : `$(pulse) Daily Progress: ${Math.round(goal.progressRatio * 100)}%`,
        description: `${summary.editEventCount}/${goal.threshold.minEdits} edits · ${summary.qualifyingCharacters}/${goal.threshold.minChars} chars · ${summary.filesModified}/${goal.threshold.minFiles} files`,
        detail: `Raw chars: +${summary.charactersAdded} / -${summary.charactersDeleted} · Saves: ${summary.saveEventCount} · Nav events: ${summary.navigationEvents}`
      },
      {
        label: `$(flame) Coding Streak: ${streak.currentStreak} day(s)`,
        description: `Longest: ${streak.longestStreak} · Total qualifying days: ${streak.totalQualifyingDays}`
      }
    ];

    const langs = Object.entries(summary.languages || {}).sort(
      (a, b) => b[1].editEventCount - a[1].editEventCount
    );
    for (const [lang, st] of langs) {
      items.push({
        label: `$(code) ${lang}`,
        description: `${st.editEventCount} edits · +${st.charactersAdded} / -${st.charactersDeleted} chars · ${st.filesModified} file(s)`
      });
    }

    items.push(
      {
        label: paused ? '$(play) Resume Activity Tracking' : '$(debug-pause) Pause Activity Tracking',
        action: 'togglePause'
      },
      {
        label: syncManager?.syncEnabled ? '$(cloud-upload) Sync Queued Activity Now' : '$(plug) Connect Account (Opt-In Sync)',
        action: syncManager?.syncEnabled ? 'syncNow' : 'connect'
      },
      ...(syncManager?.syncEnabled
        ? [{ label: '$(organization) View Friends Progress', action: 'friends' }]
        : []),
      {
        label: '$(export) Export Local Activity Data (JSON)',
        action: 'export'
      },
      {
        label: '$(trash) Clear All Local Activity Data',
        action: 'clear'
      }
    );

    const picked = await vscodeApi.window.showQuickPick(items, {
      title: `Devora — ${snap.localDate} (${syncManager?.syncEnabled ? 'Opt-In Sync Active' : 'Local Offline Mode'})`,
      placeHolder: 'Inspect today’s coding activity or manage tracking'
    });

    if (picked?.action === 'togglePause') {
      await vscodeApi.commands.executeCommand('devora.togglePause');
    } else if (picked?.action === 'syncNow') {
      await vscodeApi.commands.executeCommand('devora.syncNow');
    } else if (picked?.action === 'connect') {
      await vscodeApi.commands.executeCommand('devora.connectAccount');
    } else if (picked?.action === 'friends') {
      await vscodeApi.commands.executeCommand('devora.showFriendsStatus');
    } else if (picked?.action === 'export') {
      await vscodeApi.commands.executeCommand('devora.exportLocalData');
    } else if (picked?.action === 'clear') {
      await vscodeApi.commands.executeCommand('devora.clearLocalData');
    }
  });

  const togglePauseCmd = vscodeApi.commands.registerCommand('devora.togglePause', async () => {
    const nextPaused = !isPaused();
    await setPaused(nextPaused);
    vscodeApi.window.showInformationMessage(
      nextPaused
        ? 'Devora: Activity tracking paused.'
        : 'Devora: Activity tracking resumed.'
    );
  });

  const exportCmd = vscodeApi.commands.registerCommand('devora.exportLocalData', async () => {
    await statisticsManager.flush();
    const payload = await storageManager.exportAllData();
    const doc = await vscodeApi.workspace.openTextDocument({
      language: 'json',
      content: JSON.stringify(payload, null, 2)
    });
    await vscodeApi.window.showTextDocument(doc);
  });

  const clearCmd = vscodeApi.commands.registerCommand('devora.clearLocalData', async () => {
    const confirmation = await vscodeApi.window.showWarningMessage(
      'Delete all locally stored Devora activity summaries and streak history? This cannot be undone.',
      { modal: true },
      'Delete Local Data'
    );
    if (confirmation !== 'Delete Local Data') {
      return;
    }
    await storageManager.clearAllData({ rotateSalt: true });
    if (syncManager) {
      await syncManager.clearQueue();
    }
    if (privacyManager) {
      const nextSalt = await storageManager.getOrCreateLocalSalt();
      privacyManager.updateConfig({ localSalt: nextSalt });
    }
    statisticsManager.resetInMemory();
    vscodeApi.window.showInformationMessage('Devora: All local activity data cleared.');
  });

  const connectCmd = vscodeApi.commands.registerCommand('devora.connectAccount', async () => {
    if (!syncManager) {
      return;
    }
    const token = await vscodeApi.window.showInputBox({
      title: 'Devora — Opt-In Cloud Sync',
      prompt: 'Paste your Devora IDE token (dv_live_...) from the web dashboard Onboarding/Settings page, or cancel to open the web dashboard.',
      password: true,
      placeHolder: 'dv_live_...'
    });
    if (!token) {
      return;
    }
    if (!token.trim().startsWith('dv_live_')) {
      vscodeApi.window.showErrorMessage('Invalid Devora token format (expected dv_live_...).');
      return;
    }
    await syncManager.setToken(token.trim());
    const cfg = vscodeApi.workspace.getConfiguration('devora');
    await cfg.update('syncEnabled', true, true);
    const result = await syncManager.flush({ force: true });
    vscodeApi.window.showInformationMessage(
      result.authError
        ? 'Devora: Token rejected by server. Please check your token in Settings.'
        : 'Devora: Account connected! Opt-in sync is now active.'
    );
  });

  const syncNowCmd = vscodeApi.commands.registerCommand('devora.syncNow', async () => {
    if (!syncManager || !syncManager.syncEnabled) {
      vscodeApi.window.showInformationMessage('Devora: Cloud sync is disabled. Connect your account to enable opt-in sync.');
      return;
    }
    const result = await syncManager.flush({ force: true });
    if (result.authError) {
      vscodeApi.window.showWarningMessage('Devora: Session/token unauthorized. Please reconnect your account.');
    } else {
      vscodeApi.window.showInformationMessage(
        `Devora: Synced ${result.synced} activity summary batch(es). Remaining queued: ${result.remaining ?? 0}.`
      );
    }
  });

  const disconnectCmd = vscodeApi.commands.registerCommand('devora.disconnectAccount', async () => {
    if (!syncManager) {
      return;
    }
    await syncManager.clearToken();
    const cfg = vscodeApi.workspace.getConfiguration('devora');
    await cfg.update('syncEnabled', false, true);
    vscodeApi.window.showInformationMessage('Devora: Account disconnected. Tracking remains local-only.');
  });

  const friendsCmd = vscodeApi.commands.registerCommand('devora.showFriendsStatus', async () => {
    if (!syncManager || !(await syncManager.isConnected())) {
      vscodeApi.window.showInformationMessage('Connect your Devora account first to view friend activity.');
      return;
    }
    try {
      const friends = await syncManager.fetchFriends();
      const accepted = friends.filter((f) => f.status === 'accepted');
      if (accepted.length === 0) {
        vscodeApi.window.showInformationMessage('No accepted friends yet. Add friends on the Devora web dashboard!');
        return;
      }
      const items = accepted.map((f) => ({
        label: `${f.goalMetToday ? '$(pass-filled)' : '$(circle-outline)'} ${f.displayName} (@${f.handle})`,
        description: `${f.editsToday} edits today · ${f.currentStreak}d streak · Friend Streak: ${f.friendStreak}d`
      }));
      await vscodeApi.window.showQuickPick(items, {
        title: 'Devora — Friends Today',
        placeHolder: 'Friend streaks & today coding progress'
      });
    } catch (err) {
      vscodeApi.window.showWarningMessage(`Devora: Unable to load friends (${err.message}).`);
    }
  });

  return [showSummaryCmd, togglePauseCmd, exportCmd, clearCmd, connectCmd, syncNowCmd, disconnectCmd, friendsCmd];
}

module.exports = { registerCommands };
