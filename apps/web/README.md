# Devora Web Dashboard

**DEVORΛ — CODE. GROW. REPEAT.**

Next.js + React + Tailwind CSS frontend supporting Warm Ivory Light Mode (`#EAE7DF`) and Charcoal Dark Mode (`#141413` / `#202020`).

## Pages

- `/` — Editorial landing page, interactive threshold preview, security overview, GitHub Star & Buy Me a Chai links, and ecosystem downloads.
- `/login` & `/signup` — Dedicated Argon2id / OAuth / TOTP MFA authentication pages.
- `/downloads` — Direct downloads for VS Code `.vsix`, Android `.apk` (with QR code), and Rust CLI / Neovim setup.
- `/dashboard`, `/friends`, `/quests`, `/leaderboards`, `/practice`, `/onboarding`, `/settings`, `/u/[handle]` — Persistent zero-flicker authenticated workspace.

## Commands

```bash
cd apps/web
npm test
npm run dev
npm run build
```
