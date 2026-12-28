# Devora for VS Code

**DEVORΛ — CODE. GROW. REPEAT.**

Privacy-first, activity-first coding consistency tracker and daily streak companion for Visual Studio Code.

## Installation

### Option 1: Install Prebuilt VSIX
Download `devora-vscode-0.1.0.vsix` from the Devora web app (`/downloads`) or [GitHub Releases](https://github.com/Debanjan110d/devora/releases/latest/download/devora-vscode-0.1.0.vsix), then run:

```bash
code --install-extension devora-vscode-0.1.0.vsix
```

Or open the Extensions sidebar (`Ctrl+Shift+X`) → `...` menu → **Install from VSIX...**.

### Option 2: Package from Source
```bash
cd apps/vscode-extension
npx @vscode/vsce package --out devora-vscode-0.1.0.vsix
```

## Pairing With Your Devora Account

1. Open `/onboarding` or `/settings` on Devora Web and generate an IDE token (`dv_live_...`).
2. Run **Devora: Connect Account** from the Command Palette (`Ctrl+Shift+P`) or click **Open in VS Code** on `/onboarding`.
3. Cloud sync is **opt-in** and stores tokens encrypted inside VS Code `SecretStorage`.

## What Is Tracked Locally

- Programming language (`TextDocument.languageId`)
- Edit event counts, characters added, and characters deleted (`TextDocumentContentChangeEvent`, capped against bulk-paste inflation)
- File save counts (`onDidSaveTextDocument`)
- Pseudonymous workspace/file hashes computed locally via HMAC-SHA256

## What Is Never Collected

- Source code or file contents (`document.getText()` is never called)
- Clipboard contents
- Absolute filesystem paths
- Sensitive files (`.env*`, `*.pem`, `*.key`, `*secret*`, `*credentials*`, `node_modules/`, `.git/`)
