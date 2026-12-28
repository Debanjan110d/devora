# Changelog

All notable changes to **Devora for VS Code** (`DebanjanDutta.devora-vscode`) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-28

### Added
- **Offline-first, activity-first coding telemetry**: measures real document edits, characters added/deleted (with bulk-paste capping), modified files, saves, and active `languageId` directly inside VS Code without counting idle open windows.
- **Daily coding goals & streaks**: configurable `light`, `standard`, `deep`, or `custom` daily thresholds with live Status Bar progress and streak indicators.
- **Privacy boundary**: strict local filtering drops `.env*`, `*.pem`, `*.key`, `*secret*`, `*credentials*`, `node_modules/`, and `.git/`, and never reads source code (`document.getText()` is never called).
- **Opt-in cloud sync & SecretStorage**: pairs via `vscode://DebanjanDutta.devora-vscode/auth` URI handler or `Devora: Connect Account`, encrypts API tokens (`dv_live_...`) via VS Code `SecretStorage`, and buffers offline edits in a bounded local queue with exponential backoff.
- **Command Palette controls**: today's summary, pause/resume tracking, JSON data export, complete local data deletion, manual sync, friend progress QuickPick, and one-click disconnect.
