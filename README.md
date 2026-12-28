# DEVORΛ — CODE. GROW. REPEAT.

Privacy-first, activity-first developer consistency, social accountability, and contextual coding practice ecosystem.

- **Repository:** [github.com/Debanjan110d/devora](https://github.com/Debanjan110d/devora)
- **Live Platform:** [devora-ochre-five.vercel.app](https://devora-ochre-five.vercel.app)
- **Downloads:** [VS Code `.vsix`](https://github.com/Debanjan110d/devora/releases/latest/download/devora-vscode-0.1.0.vsix) · [Android `.apk`](https://github.com/Debanjan110d/devora/releases/latest/download/devora-android.apk)
- **Brand Identity:** Warm Ivory `#EAE7DF` · Charcoal `#202020` · Stone `#77736C` · Surface `#FFFFFF`

---

## Ecosystem Architecture

| Package | Stack | Responsibility |
|---|---|---|
| [`apps/vscode-extension`](apps/vscode-extension/README.md) | JavaScript · VS Code API | Offline-first activity capture (meaningful edits, diffs, saves, languages). Never calls `document.getText()`. |
| [`apps/api-rust`](apps/api-rust) | Rust · Axum · SQLx · PostgreSQL | Core REST API, streak calculations, Argon2id auth, OAuth, TOTP MFA, RBAC, rate limiting & audit logs. |
| [`apps/web`](apps/web/README.md) | Next.js · React · Tailwind CSS | Warm Ivory / Charcoal Light & Dark dashboard, 365-day heatmap, quests, leaderboards, settings & downloads. |
| [`apps/mobile`](apps/mobile/README.md) | React Native · Expo | Android companion for streaks, friend milestones, co-op quests, and push reminders. |
| [`apps/cli-rust`](apps/cli-rust) & [`integrations/neovim`](integrations/neovim) | Rust · Lua | Multi-IDE terminal and Neovim activity sync via `/v1/activity/sync`. |
| [`services/ai-python`](services/ai-python) | Python · FastAPI · Pydantic | Contextual practice drill generator and notification coalescer. |

---

## Activity-First Model (No Idle Time Inflation)

Devora rewards genuine daily engineering discipline, not open windows:

1. **Editing Events** — tracks meaningful document changes (`onDidChangeTextDocument`), anti-paste character capping, modified file counts, and saves (`onDidSaveTextDocument`).
2. **Privacy Boundary** — sensitive paths (`.env*`, `*.pem`, `*.key`, `*secret*`, `*credentials*`, `node_modules/`, `.git/`) are dropped locally. File paths and source code are **never uploaded**.
3. **Fair Play Leaderboards** — weekly friend boards rank by **qualifying days met (Mon–Sun)** first, tie-broken by daily-capped meaningful edits (`max 200/day`).

---

## Security Controls

- **Password Hashing:** Argon2id memory-hard hashing with constant-time dummy verification for unknown accounts.
- **Session & CSRF Hardening:** `HttpOnly`, `SameSite=Lax`, `Secure` session cookies with token rotation + HMAC-bound CSRF protection (`X-CSRF-Token`).
- **Two-Factor Authentication (MFA):** RFC 6238 TOTP secrets encrypted at rest with AES-256-GCM plus 8 SHA-256 hashed single-use recovery codes.
- **Database Isolation:** Supabase PostgreSQL connected over IPv4 Supavisor transaction pooling (`port 6543`) using a dedicated least-privilege `devora_api` role with Row-Level Security enabled across all 17 tables (`anon` & `authenticated` PostgREST access revoked).
- **HTTP Headers & Validation:** Strict server-side Zod/Rust input validation, parameterized SQLx queries, per-IP/account rate limiting, security audit logging, and CSP/HSTS/X-Frame-Options headers.

---

## Downloads & Quick Install

### VS Code Extension (`.vsix`)
Download [`devora-vscode-0.1.0.vsix`](apps/web/public/downloads/devora-vscode-0.1.0.vsix) or run:
```bash
code --install-extension devora-vscode-0.1.0.vsix
```

### Android Companion (`.apk`)
Download the CI-built APK from the [Latest Release](https://github.com/Debanjan110d/devora/releases/latest/download/devora-android.apk) or visit the **Downloads** tab inside Devora Web to scan the QR code from your phone.

### Rust CLI & Neovim
```bash
cargo install --path apps/cli-rust
```

---

## Run Automated Tests Locally

```powershell
# 1. VS Code Extension (15 tests)
cd apps\vscode-extension; npm test

# 2. Rust Backend API (unit + integration tests)
cd ..\api-rust; cargo test

# 3. Rust Multi-IDE CLI (2 tests)
cd ..\cli-rust; cargo test

# 4. Python AI & Notification Coalescer (3 tests)
cd ..\..\services\ai-python; .\.venv\Scripts\pytest.exe -v

# 5. Expo Mobile Companion Logic (2 tests)
cd ..\..\apps\mobile; npm test

# 6. Next.js Web Tests & Production Build (4 tests + Next.js build)
cd ..\web; npm test; npm run build
```

---

## Support & Contributing

- Star the repository on [GitHub](https://github.com/Debanjan110d/devora) to follow releases.
- Support ongoing hosting & open-source development via **Buy Me a Chai** in the web navigation bar.
