# Devora for Visual Studio Code

**DEVORA — CODE. GROW. REPEAT.**

Privacy-first, activity-first coding consistency tracker, daily streak companion, and friend accountability inside Visual Studio Code.

- **Web Platform:** [https://devora-ochre-five.vercel.app](https://devora-ochre-five.vercel.app)
- **Source Code:** [https://github.com/Debanjan110d/devora](https://github.com/Debanjan110d/devora)
- **Issue Tracker & Support:** [SUPPORT.md](https://github.com/Debanjan110d/devora/blob/main/apps/vscode-extension/SUPPORT.md)

---

## Why Devora?

Devora helps you build a consistent daily coding habit without time-tracking bloat or privacy compromises:

- **Activity-First Tracking:** Measures meaningful editing events, modified files, saves, and programming languages (`languageId`) with built-in anti-paste capping—keeping an editor open overnight never inflates streaks.
- **Useful Offline from Day 1:** Works completely offline without an account. View your daily goal progress and coding streak directly in the VS Code Status Bar.
- **Opt-In Cloud Sync & Social Accountability:** Connect your Devora account to sync compact daily summaries to the [web dashboard](https://devora-ochre-five.vercel.app), compare streaks with friends, and join 7-day co-op quests.

---

## Features

- Live Status Bar indicator showing daily goal completion and active coding streak (`Paused` state supported).
- Configurable goal presets:
  - **Light:** `15` edits · `100` qualifying chars · `1` file
  - **Standard (default):** `30` edits · `250` qualifying chars · `1` file
  - **Deep:** `60` edits · `600` qualifying chars · `2` files
  - **Custom:** set exact `devora.customGoal.*` thresholds.
- Bounded offline sync queue with automatic exponential backoff when your network or backend is unavailable.
- One-click **Export Local Activity Data (JSON)** and **Clear All Local Activity Data**.

---

## Quick Start & Account Pairing

1. Install **Devora** from the Visual Studio Marketplace (or install `devora-vscode-0.1.0.vsix` via **Extensions → `...` → Install from VSIX...**).
2. *(Optional for Cloud Sync)* Sign up at [https://devora-ochre-five.vercel.app](https://devora-ochre-five.vercel.app) and visit **Onboarding** or **Settings** to generate a scoped IDE token.
3. Click **Open in VS Code** on the onboarding page—or open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`), run **`Devora: Connect Account (Opt-In Cloud Sync)`**, and paste your token.
4. To stop syncing at any time, run **`Devora: Disconnect Account & Pause Sync`**.

---

## Commands

| Command | Description |
|---|---|
| `Devora: Show Today's Summary` | Inspect daily progress, language breakdown, and streak summary |
| `Devora: Pause / Resume Activity Tracking` | Immediately pause or resume all local event recording |
| `Devora: Connect Account (Opt-In Cloud Sync)` | Pair VS Code using a scoped Devora token stored in SecretStorage |
| `Devora: Sync Queued Activity Now` | Force an immediate sync flush of buffered activity summaries |
| `Devora: Disconnect Account & Pause Sync` | Delete the stored token from SecretStorage and disable sync |
| `Devora: View Friends Progress` | View accepted friends' daily streaks and goal status when connected |
| `Devora: Export Local Activity Data (JSON)` | Open a JSON export of all locally stored summaries and streaks |
| `Devora: Clear All Local Activity Data` | Permanently wipe local summaries, queue, and rotate your local hash salt |

---

## Extension Settings

- `devora.syncEnabled` (default `false`): Opt-in toggle for cloud synchronization.
- `devora.apiUrl` (default `https://devora-ochre-five.vercel.app`): Backend URL used only when sync is enabled.
- `devora.privacyMode` (`strict` | `standard`, default `strict`): `strict` omits file hashes and keeps only locally HMAC-hashed project identifiers.
- `devora.goalPreset` (`light` | `standard` | `deep` | `custom`, default `standard`): Daily goal preset.
- `devora.ignorePatterns`: Additional path patterns excluded from tracking.
- `devora.timezone`: Optional IANA timezone override (e.g. `Asia/Kolkata`).

---

## Privacy & Security Disclosures

### What Is Collected Locally (and Sent Only When Opt-In Sync Is Enabled)
- Programming language identifiers (`TextDocument.languageId`)
- Edit event counts, characters added/deleted counts (capped per event against large pastes), modified file counts, and save counts
- Locally computed HMAC-SHA256 pseudonymous workspace/project hashes (and optional file hashes only if `devora.privacyMode` is switched to `standard`)

### What Is Never Collected
- **Source code or file contents:** `document.getText()` is never called and source contents are never inspected or uploaded.
- **Clipboard contents** or keystroke text.
- **Absolute filesystem paths** or local usernames.
- **Sensitive paths:** Environment files, private keys, certificate/credential files, dependency directories (`node_modules/`), and `.git/` metadata are dropped before events enter any queue.

### Token Storage, Network Failures & Shared Social Data
- Scoped Devora API tokens are stored encrypted in **VS Code SecretStorage**, never logged to console/telemetry, and cleared immediately on disconnect.
- If a token expires or is rejected by the server, sync stops retrying with that credential until you reconnect; transient offline/network errors queue compact rollups locally (capped at `2000` buckets) and back off automatically.
- **Social visibility:** Friends and weekly leaderboards only display aggregate daily consistency, streaks, and capped edit scores according to your profile privacy visibility (`friends`, `public`, or `private`) configured in [Settings](https://devora-ochre-five.vercel.app/settings). File hashes and workspace identifiers are never shared socially.
- Platform overview and documentation: [https://devora-ochre-five.vercel.app](https://devora-ochre-five.vercel.app).

---

## Troubleshooting

- **Status bar does not increment on cursor clicks or idle tabs:** This is expected—Devora counts real document edits and saves, not passive navigation or idle time.
- **Token rejected after regenerating on Web:** Run `Devora: Disconnect Account & Pause Sync` and re-pair via `Devora: Connect Account`.
- Need more help? See [SUPPORT.md](https://github.com/Debanjan110d/devora/blob/main/apps/vscode-extension/SUPPORT.md) or file an issue on [GitHub](https://github.com/Debanjan110d/devora/issues).
