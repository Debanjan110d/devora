'use strict';

const crypto = require('node:crypto');
const path = require('node:path');

/**
 * Allowed VS Code document URI schemes that represent developer-authored code/files.
 * Excludes output channels, debug consoles, git diff virtual docs, and settings UI.
 */
const ALLOWED_SCHEMES = new Set(['file', 'vscode-remote', 'untitled']);

/**
 * Hardcoded sensitive path/filename patterns that are ALWAYS dropped before
 * entering statistics, local disk storage, or sync queues.
 */
const SENSITIVE_PATTERNS = [
  /(^|[\\/])\.env(\.|$)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /id_rsa/i,
  /id_ed25519/i,
  /secret/i,
  /credentials/i,
  /(^|[\\/])node_modules([\\/]|$)/i,
  /(^|[\\/])\.git([\\/]|$)/i
];

/**
 * Converts a simple glob or substring ignore pattern into a RegExp.
 * @param {string} pattern
 * @returns {RegExp|null}
 */
function compileUserPattern(pattern) {
  const trimmed = String(pattern || '').trim();
  if (!trimmed) {
    return null;
  }
  const escaped = trimmed
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/\\\\]*')
    .replace(/\?/g, '.');
  return new RegExp(escaped, 'i');
}

/**
 * Computes a pseudonymous HMAC-SHA256 hex digest using a local secret salt.
 * Note: Hashes are pseudonymous identifiers, not guaranteed anonymous data.
 * @param {string} salt
 * @param {string} value
 * @returns {string}
 */
function hmacSha256(salt, value) {
  return crypto.createHmac('sha256', salt).update(value).digest('hex');
}

/**
 * Pre-persistence privacy gate for Duo Pulse.
 * Ensures sensitive files, absolute filesystem paths, and file contents
 * never reach statistics, local storage, or future sync queues.
 */
class PrivacyManager {
  /**
   * @param {object} options
   * @param {string} options.localSalt - 256-bit local secret salt from SecretStorage.
   * @param {'strict'|'standard'} [options.privacyMode='strict']
   * @param {string[]} [options.ignorePatterns=[]]
   */
  constructor({ localSalt, privacyMode = 'strict', ignorePatterns = [] }) {
    if (!localSalt || typeof localSalt !== 'string') {
      throw new Error('PrivacyManager requires a non-empty localSalt.');
    }
    this.localSalt = localSalt;
    this.privacyMode = privacyMode === 'standard' ? 'standard' : 'strict';
    this.userIgnoreRegexes = ignorePatterns
      .map(compileUserPattern)
      .filter(Boolean);
  }

  /**
   * Updates configuration dynamically when user settings change or salt rotates.
   * @param {{ localSalt?: string, privacyMode?: 'strict'|'standard', ignorePatterns?: string[] }} config
   */
  updateConfig({ localSalt, privacyMode, ignorePatterns }) {
    if (localSalt && typeof localSalt === 'string') {
      this.localSalt = localSalt;
    }
    if (privacyMode) {
      this.privacyMode = privacyMode === 'standard' ? 'standard' : 'strict';
    }
    if (Array.isArray(ignorePatterns)) {
      this.userIgnoreRegexes = ignorePatterns
        .map(compileUserPattern)
        .filter(Boolean);
    }
  }

  /**
   * Checks whether a document URI scheme and relative path are permitted.
   * @param {{ scheme?: string, fsPath?: string, relativePath?: string }} target
   * @returns {boolean}
   */
  isAllowedTarget({ scheme, fsPath, relativePath }) {
    if (!scheme || !ALLOWED_SCHEMES.has(scheme)) {
      return false;
    }
    const candidate = relativePath || (fsPath ? path.basename(fsPath) : '');
    if (!candidate) {
      return scheme === 'untitled';
    }
    const normalized = candidate.replace(/\\/g, '/');
    for (const pattern of SENSITIVE_PATTERNS) {
      if (pattern.test(normalized)) {
        return false;
      }
    }
    for (const regex of this.userIgnoreRegexes) {
      if (regex.test(normalized)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Sanitizes raw editor context into pseudonymous metadata only.
   * Returns null if the target is disallowed or sensitive.
   * @param {object} rawContext
   * @param {string} rawContext.scheme
   * @param {string} [rawContext.fsPath]
   * @param {string} [rawContext.relativePath]
   * @param {string} [rawContext.workspaceName]
   * @param {string} [rawContext.languageId]
   * @returns {{
   *   languageId: string,
   *   projectHash: string,
   *   fileHash: string|null,
   *   localFileKey: string
   * }|null}
   */
  sanitizeDocumentContext(rawContext) {
    if (!rawContext || !this.isAllowedTarget(rawContext)) {
      return null;
    }

    const languageId = String(rawContext.languageId || 'plaintext')
      .trim()
      .toLowerCase()
      .slice(0, 40) || 'plaintext';

    const workspaceKey = rawContext.workspaceName
      ? `ws:${String(rawContext.workspaceName)}`
      : 'ws:no-workspace';
    const projectHash = hmacSha256(this.localSalt, workspaceKey);

    // Relative path only; never feed absolute fsPath into persistent identifiers.
    const safeRelative = rawContext.relativePath
      ? String(rawContext.relativePath).replace(/\\/g, '/')
      : `untitled:${languageId}`;

    // Local-only key for counting unique modified files today without saving paths.
    const localFileKey = hmacSha256(this.localSalt, `${workspaceKey}:${safeRelative}`);

    // Strict mode (default) omits fileHash from sync/external metadata.
    const fileHash = this.privacyMode === 'standard' ? localFileKey : null;

    return {
      languageId,
      projectHash,
      fileHash,
      localFileKey
    };
  }
}

module.exports = {
  PrivacyManager,
  ALLOWED_SCHEMES,
  SENSITIVE_PATTERNS,
  hmacSha256
};
