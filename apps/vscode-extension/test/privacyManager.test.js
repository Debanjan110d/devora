'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PrivacyManager } = require('../src/privacyManager');

const SALT = '0123456789abcdef'.repeat(4);

test('PrivacyManager drops sensitive files and excluded schemes before persistence', () => {
  const pm = new PrivacyManager({ localSalt: SALT, privacyMode: 'strict' });

  const blocked = [
    { scheme: 'output', relativePath: 'extension-output', workspaceName: 'repo', languageId: 'log' },
    { scheme: 'vscode-settings', relativePath: 'settings.json', workspaceName: 'repo', languageId: 'json' },
    { scheme: 'file', relativePath: '.env', workspaceName: 'repo', languageId: 'dotenv' },
    { scheme: 'file', relativePath: 'config/.env.production', workspaceName: 'repo', languageId: 'dotenv' },
    { scheme: 'file', relativePath: 'certs/server.pem', workspaceName: 'repo', languageId: 'plaintext' },
    { scheme: 'file', relativePath: 'keys/id_rsa', workspaceName: 'repo', languageId: 'plaintext' },
    { scheme: 'file', relativePath: 'src/client_secret.json', workspaceName: 'repo', languageId: 'json' },
    { scheme: 'file', relativePath: 'node_modules/pkg/index.js', workspaceName: 'repo', languageId: 'javascript' },
    { scheme: 'file', relativePath: '.git/COMMIT_EDITMSG', workspaceName: 'repo', languageId: 'git-commit' }
  ];

  for (const ctx of blocked) {
    assert.equal(pm.sanitizeDocumentContext(ctx), null, `Expected ${ctx.relativePath} (${ctx.scheme}) to be blocked`);
  }
});

test('PrivacyManager respects user ignorePatterns', () => {
  const pm = new PrivacyManager({
    localSalt: SALT,
    privacyMode: 'strict',
    ignorePatterns: ['*.generated.js', 'private-notes/*']
  });

  assert.equal(
    pm.sanitizeDocumentContext({
      scheme: 'file',
      relativePath: 'src/api.generated.js',
      workspaceName: 'app',
      languageId: 'javascript'
    }),
    null
  );
  assert.equal(
    pm.sanitizeDocumentContext({
      scheme: 'file',
      relativePath: 'private-notes/todo.md',
      workspaceName: 'app',
      languageId: 'markdown'
    }),
    null
  );
  assert.notEqual(
    pm.sanitizeDocumentContext({
      scheme: 'file',
      relativePath: 'src/app.js',
      workspaceName: 'app',
      languageId: 'javascript'
    }),
    null
  );
});

test('strict mode omits fileHash and never leaks workspace or path strings', () => {
  const pm = new PrivacyManager({ localSalt: SALT, privacyMode: 'strict' });
  const sanitized = pm.sanitizeDocumentContext({
    scheme: 'file',
    fsPath: 'D:\\projects\\secret-client-repo\\src\\index.js',
    relativePath: 'src\\index.js',
    workspaceName: 'secret-client-repo',
    languageId: 'JavaScript'
  });

  assert.equal(sanitized.languageId, 'javascript');
  assert.equal(sanitized.fileHash, null);
  assert.match(sanitized.projectHash, /^[a-f0-9]{64}$/);
  assert.match(sanitized.localFileKey, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(sanitized).includes('secret-client-repo'), false);
  assert.equal(JSON.stringify(sanitized).includes('index.js'), false);
});

test('standard mode populates pseudonymous fileHash', () => {
  const pm = new PrivacyManager({ localSalt: SALT, privacyMode: 'standard' });
  const sanitized = pm.sanitizeDocumentContext({
    scheme: 'file',
    relativePath: 'src/index.js',
    workspaceName: 'duo-pulse',
    languageId: 'javascript'
  });

  assert.equal(sanitized.fileHash, sanitized.localFileKey);
  assert.match(sanitized.fileHash, /^[a-f0-9]{64}$/);
});
