# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Mùa thu lộng lẫy" — a multilingual auto-narration system for an outdoor festival (university software-engineering project). Code comments, UI text and docs are in Vietnamese; keep new comments/docs in Vietnamese to match. Comments often reference use-case IDs (`UC03`, `UC09`, `UC13`…).

Note: the git repo root is the parent folder; this project lives in the `mua-thu-long-lay/` subfolder, so `.github/workflows` here only run on GitHub if this folder is pushed as its own repo root.

## Commands

Node 24 (`.nvmrc`), npm workspaces (`packages/*`, `apps/*`). Run from this folder:

```bash
npm install
npm run dev:api      # Express API on :3001 (needs apps/api/.env, copy from .env.example)
npm run dev:web      # admin web, Vite on :5173
npm run dev:guest    # guest mobile web, Vite --host on :5174 (HTTPS self-signed, needed for camera/GPS on phones)
npm run check        # everything CI runs: lint, format:check, typecheck, test, build:web, build:guest
npm run lint         # oxlint apps packages
npm run format       # prettier (singleQuote, printWidth 140, trailingComma all)
npm test             # all workspace tests
```

Single tests:

```bash
npm test -w @mtll/shared                         # Vitest, packages/shared/test
npm test -w @mtll/shared -- test/db.test.ts -t "name"   # one file / one test name
npm test -w web                                  # Vitest + jsdom, apps/web/test
npm test -w api                                  # node --test test/mymemory.test.js
```

API helpers (in `apps/api`): `npm run test-db` (check SQL Server connection), `npm run create-admin -- email pass "Full Name"`.

## Architecture 

```
apps/guest  (React/Vite, phone browser) ─┐
apps/web    (React/Vite, admin)          ├─ /api (Vite proxy → :3001) ─ apps/api (Express 5 + mssql) ─ SQL Server
packages/shared (@mtll/shared, TS source, no build step) ─ imported by guest + web
```

- **`packages/shared`** is the core: seed festival data (`data/festival.ts`: 5 zones, 16 stalls, 4 shows), types, i18n (6 langs: vi, en, zh, ko, ja, de; `Localized` text with fallback via `resolveText`/`pickLang`), UI `messages`, geofencing (`geo.ts`: zone tracker, map↔lat/lng), QR codes, schedule, stamps. `db.ts` contains pure functions converting between in-code types and SQL table rows (`ContentRows`, `rowsToContent`, `zoneToRow`, `translationRows`…) — the API returns exactly `ContentRows`, so any schema change touches `database/MuaThuLongLay.sql`, `apps/api/src/server.js` and `db.ts` together.
- **`apps/api`** is plain JS (ESM, no TypeScript, not typechecked). Single `server.js` with all routes; `db.js` is the mssql pool from env vars. Staff auth: bcrypt check against `staff_users`, in-memory session tokens (`Authorization: Bearer`), lost on restart. Public endpoints: `/api/content` (approved translations only), `/api/visits`, `/api/presence`. Staff endpoints are guarded by `requireStaff`. Uploaded stall images go to `apps/api/uploads/` (served at `/api/uploads`); sample images in `apps/api/images/` (`/api/images`). Machine translation via `mymemory.js` (MyMemory API, chunks ≤450 chars, applies the glossary table before sending).
- **Offline/demo fallback is a core design rule:** both web apps must keep working without the API (e.g. on GitHub Pages). Admin web (`lib/auth.tsx` → `apiAvailable()`) switches to `mode: 'local'`, demo login, and stores data in localStorage (`lib/store.tsx`); translation falls back to `demoTranslate`. Guest web (`state/content.tsx`) falls back to the bundled `festival` data when `fetchContent()` returns null.
- **Translation workflow:** each translation row has status `draft | approved | outdated` (`missing` = no row). Editing Vietnamese source marks existing translations `outdated`. Guests see only approved text.
- **Guest app:** GPS zone entry (`useZoneTracking` + shared zone tracker) triggers narration via browser Web Speech API (`audio/narrator.ts`, sentence-by-sentence with estimated duration/seek). Stalls are opened via QR links `#/s/<stallId>` (hash routing) or typed codes; stamps and settings live in localStorage. Off-site, tapping a zone on the map simulates being there.
- **Deploy:** `deploy-web.yml` builds admin web with `BASE_PATH=/<repo>/` and copies the guest build into `dist/khach/` (guest uses `base: './'`; `VITE_API_URL` repo var points it at a real API).
