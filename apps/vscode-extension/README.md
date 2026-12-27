# Duo Pulse for VS Code

Privacy-first, activity-first coding consistency tracker.

## What Is Tracked Locally

- Programming language (`TextDocument.languageId`)
- Edit event counts, characters added, and characters deleted (`TextDocumentContentChangeEvent`)
- File save counts (`onDidSaveTextDocument`)
- Pseudonymous workspace/file hashes computed locally via HMAC-SHA256

## What Is Never Collected

- Source code or file contents (`document.getText()` is never called)
- Clipboard contents
- Absolute filesystem paths
- Sensitive files (`.env*`, `*.pem`, `*.key`, `*secret*`, `*credentials*`, `node_modules/`, `.git/`)
