'use strict';

const path = require('node:path');

/**
 * Subscribes to native VS Code Extension APIs to capture coding activity
 * without ever reading source file contents or clipboard state.
 */
class ActivityMonitor {
  /**
   * @param {object} deps
   * @param {typeof import('vscode')} deps.vscodeApi
   * @param {import('./privacyManager').PrivacyManager} deps.privacyManager
   * @param {import('./activityProcessor').ActivityProcessor} deps.activityProcessor
   * @param {(processedEvent: object) => void} deps.onActivity
   * @param {(focused: boolean) => void} [deps.onFocusChange]
   */
  constructor({ vscodeApi, privacyManager, activityProcessor, onActivity, onFocusChange }) {
    this.vscode = vscodeApi;
    this.privacyManager = privacyManager;
    this.activityProcessor = activityProcessor;
    this.onActivity = onActivity;
    this.onFocusChange = onFocusChange || (() => {});
    this.paused = false;
    this.isFocused = Boolean(this.vscode.window?.state?.focused ?? true);
    this.disposables = [];
  }

  /**
   * Starts listening to VS Code editor and workspace events.
   * @returns {{ dispose: () => void }}
   */
  start() {
    const { workspace, window } = this.vscode;

    // 1. Inspect currently active editor on startup (navigation context only)
    if (window.activeTextEditor?.document && this.isFocused && !this.paused) {
      this.handleNavigation(window.activeTextEditor.document);
    }

    // 2. Document edits (primary coding activity via TextDocumentContentChangeEvent)
    this.disposables.push(
      workspace.onDidChangeTextDocument((event) => {
        if (this.paused || !event?.document) {
          return;
        }
        const metadata = this.extractSanitizedMetadata(event.document);
        if (!metadata) {
          return;
        }
        const processed = this.activityProcessor.processTextChange({
          metadata,
          contentChanges: event.contentChanges
        });
        if (processed) {
          this.onActivity(processed);
        }
      })
    );

    // 3. Explicit saves (checkpoint + flush trigger)
    this.disposables.push(
      workspace.onDidSaveTextDocument((document) => {
        if (this.paused || !document) {
          return;
        }
        const metadata = this.extractSanitizedMetadata(document);
        if (!metadata) {
          return;
        }
        const processed = this.activityProcessor.processSave(metadata);
        if (processed) {
          this.onActivity(processed);
        }
      })
    );

    // 4. File switching (navigation category only)
    this.disposables.push(
      window.onDidChangeActiveTextEditor((editor) => {
        if (this.paused || !this.isFocused || !editor?.document) {
          return;
        }
        this.handleNavigation(editor.document);
      })
    );

    // 5. Cursor selection movement (navigation category only, gated on focus)
    this.disposables.push(
      window.onDidChangeTextEditorSelection((event) => {
        if (this.paused || !this.isFocused || !event?.textEditor?.document) {
          return;
        }
        this.handleNavigation(event.textEditor.document);
      })
    );

    // 6. Window focus/blur (idle & focus gating)
    this.disposables.push(
      window.onDidChangeWindowState((windowState) => {
        this.isFocused = Boolean(windowState?.focused);
        const focusEvent = this.activityProcessor.processFocusChange(this.isFocused);
        this.onFocusChange(this.isFocused, focusEvent);
      })
    );

    return this;
  }

  /**
   * @param {boolean} paused
   */
  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  /**
   * @param {import('vscode').TextDocument} document
   */
  handleNavigation(document) {
    const metadata = this.extractSanitizedMetadata(document);
    if (!metadata) {
      return;
    }
    const processed = this.activityProcessor.processNavigation(metadata);
    if (processed) {
      this.onActivity(processed);
    }
  }

  /**
   * Extracts only safe metadata from a TextDocument—never calls getText().
   * @param {import('vscode').TextDocument} document
   */
  extractSanitizedMetadata(document) {
    const uri = document.uri;
    if (!uri) {
      return null;
    }

    const folder = this.vscode.workspace.getWorkspaceFolder
      ? this.vscode.workspace.getWorkspaceFolder(uri)
      : undefined;

    let relativePath = '';
    if (folder?.uri?.fsPath && uri.fsPath) {
      const candidate = path.relative(folder.uri.fsPath, uri.fsPath);
      relativePath = candidate.startsWith('..') || path.isAbsolute(candidate)
        ? path.basename(uri.fsPath)
        : candidate;
    } else if (uri.fsPath) {
      relativePath = path.basename(uri.fsPath);
    }

    const fallbackWorkspace = this.vscode.workspace.workspaceFolders?.[0]?.name;

    return this.privacyManager.sanitizeDocumentContext({
      scheme: uri.scheme,
      fsPath: uri.fsPath,
      relativePath,
      workspaceName: folder?.name || fallbackWorkspace || '',
      languageId: document.languageId
    });
  }

  dispose() {
    while (this.disposables.length > 0) {
      const disposable = this.disposables.pop();
      disposable?.dispose?.();
    }
  }
}

module.exports = { ActivityMonitor };
