'use strict';

/**
 * Manages the concise Duo Pulse status bar item in VS Code.
 */
class StatusBarController {
  /**
   * @param {typeof import('vscode')} vscodeApi
   */
  constructor(vscodeApi) {
    this.vscode = vscodeApi;
    this.item = this.vscode.window.createStatusBarItem(
      this.vscode.StatusBarAlignment.Right,
      100
    );
    this.item.command = 'duopulse.showTodaySummary';
    this.paused = false;
    this.lastSnapshot = null;
    this.item.show();
  }

  /**
   * @param {boolean} paused
   */
  setPaused(paused) {
    this.paused = Boolean(paused);
    this.render();
  }

  /**
   * @param {object} snapshot
   */
  update(snapshot) {
    this.lastSnapshot = snapshot;
    this.render();
  }

  render() {
    if (this.paused) {
      this.item.text = '$(debug-pause) Duo Pulse: Paused';
      this.item.tooltip = 'Duo Pulse tracking is paused. Click to view summary or resume.';
      return;
    }

    if (!this.lastSnapshot) {
      this.item.text = '$(pulse) Duo Pulse';
      this.item.tooltip = 'Duo Pulse is tracking coding activity locally.';
      return;
    }

    const { summary, goal, streak } = this.lastSnapshot;
    const icon = goal.goalMet ? '$(pass-filled)' : '$(pulse)';
    const editLabel = summary.editEventCount === 1 ? 'edit' : 'edits';
    this.item.text = `${icon} ${summary.editEventCount} ${editLabel} · ${streak.currentStreak}d`;

    const topLangs = Object.entries(summary.languages || {})
      .sort((a, b) => b[1].editEventCount - a[1].editEventCount)
      .slice(0, 4)
      .map(([lang, st]) => `- **${lang}**: ${st.editEventCount} edits (+${st.charactersAdded} / -${st.charactersDeleted})`)
      .join('\n');

    const lines = [
      `**Duo Pulse — Today (${this.lastSnapshot.localDate})**`,
      `Goal: ${goal.goalMet ? 'Completed' : `${Math.round(goal.progressRatio * 100)}%`} (${summary.editEventCount}/${goal.threshold.minEdits} edits, ${summary.qualifyingCharacters}/${goal.threshold.minChars} chars, ${summary.filesModified}/${goal.threshold.minFiles} files)`,
      `Chars: +${summary.charactersAdded} added / -${summary.charactersDeleted} deleted · Saves: ${summary.saveEventCount}`,
      `Streak: ${streak.currentStreak} day(s) (Best: ${streak.longestStreak})`
    ];

    if (topLangs) {
      lines.push('', '**Languages Today**', topLangs);
    }

    lines.push('', '_Click for today summary & controls (offline local mode)_');

    if (typeof this.vscode.MarkdownString === 'function') {
      const md = new this.vscode.MarkdownString(lines.join('\n\n'));
      md.isTrusted = false;
      this.item.tooltip = md;
    } else {
      this.item.tooltip = lines.join('\n');
    }
  }

  dispose() {
    this.item.dispose();
  }
}

module.exports = { StatusBarController };
