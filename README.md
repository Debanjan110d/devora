# Duo Pulse

Privacy-first, activity-first developer coding consistency, social accountability, and contextual coding practice ecosystem.

## Repository Structure (Stages 0–5 Complete)

- `apps/vscode-extension` — JavaScript VS Code extension (offline-first local tracking + opt-in cloud sync).
- `apps/api-rust` — Rust (`Axum` + `SQLx`) REST API (activity sync, rollups, streaks, friends, leaderboards, quests, push device prefs, practice attempts).
- `apps/cli-rust` & `integrations/neovim` — Rust CLI (`duopulse-cli`) and Neovim Lua plugin using the `/v1/activity/sync` contract.
- `apps/web` — JavaScript (`Next.js` + `React` + `Tailwind CSS`) web dashboard, heatmap, profiles, friends, quests, leaderboards, and practice UI.
- `apps/mobile` — JavaScript (`React Native` / `Expo`) mobile companion with push registration and Quiet Hours preferences.
- `services/ai-python` — Python (`FastAPI` + `Pydantic` + `httpx`) contextual practice drill engine & Expo Push notification coalescer.
- `docker-compose.yml` — Full-stack PostgreSQL + Rust API + Python AI service + Next.js Web deployment.

## Run All Automated Tests

```powershell
# 1. VS Code Extension (15 tests)
cd apps\vscode-extension; npm test

# 2. Rust Backend API (5 tests)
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
