---
type: reference
title: Deployment Guide
tags:
  - deployment
  - electron
  - infrastructure
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# MBM Quarry ERP — Deployment

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[AUTO_UPDATE]] · [[RELEASE]] · [[RELEASE_NOTES]] · [[ADR-004-desktop-packaging]] · [[WORKFLOW_RELEASE]]

## 1. Development Workflow
```bash
npm run electron:dev     # Launches Next.js dev server + Electron window (uses prisma/local.db)
npm run dev              # Next.js only (no Electron window)
```
- Data in local development mode is stored in `prisma/local.db` (never `prisma/dev.db`, and **never** bundled in production installers).

## 2. Building & Packaging for Production (Windows NSIS Only)
```bash
npm run electron:build-win   # npm run build → node scripts/validate-build.js → electron-builder --win
```
- `npm run prebuild` stamps `VERSION` and regenerates `sync-map.json`, `bootstrap-ddl.json`, `schema_pg.prisma`, and SQL artifacts.
- Next.js compiles with `output: 'standalone'`.
- Windows target (`package.json:134-149`): **`nsis` x64 one-click installer only** (do **not** add `portable` `.exe`; `portable` breaks `.blockmap` delta upload per [[RELEASE]]).

> [!CAUTION]
> **Packaging Break on `c881066` (`REMEDIATION_PLAN_2026_11` `P2.1`–`P2.2`)**:
> Commit `86931b0` deleted `prisma/local.db` and `.env.production` from git to prevent leaking operational data/credentials, **but** `package.json:116-123` (`build.extraResources`) still lists both files (aborting `scripts/validate-build.js`) and `desktop/main.js` (`249-261`, `402-427`, `501-505` on `c881066`) still copies/checks `standalone/prisma/local.db`.
> Remediation removes `local.db` and `.env.production` from `extraResources` and `desktop/main.js` so a clean install boots an empty `%APPDATA%\MBM Quarry V2\quarry.db` via `initializeDatabase(prisma)` (`001`–`008`+ migrations + `defaultMaterials`).

## 3. Data Persistence, Lifecycle & Credentials (`desktop/main.js`)
Business data lives outside the install directory (`%LOCALAPPDATA%\Programs\MBM Quarry V2\`) and is **never** overwritten during an application update (`GEMINI.md` data preservation).

On packaged launch, `desktop/main.js` (`package.json:86`):
1. Resolves `%APPDATA%\MBM Quarry V2\quarry.db` (`app.getPath("userData")`).
2. Passes `DATABASE_URL` (`file:...`) to the spawned Next.js standalone server (with `PRAGMA journal_mode = WAL`, `busy_timeout = 5000`, `?connection_limit=1` per `P2.3`).
3. **Runtime Sync Credentials (`P2.6`)**: Because `.env.production` is never bundled, `MBM_SYNC_USERNAME` (`mbm-desktop-sync@mbm.invalid`), `MBM_SYNC_PASSWORD`, and `MBM_SYNC_USER_ID` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) are provisioned via Windows **DPAPI** (`Electron safeStorage` -> `%APPDATA%\MBM Quarry V2\sync-credentials.enc`) during workstation commissioning (`P7.4`).
4. **Process & Single-Instance Lifecycle (`P2.2`)**: Remediation adds `'second-instance'` window focus and async `stopNextProcess()` quiescence on quit/restart/error so no orphaned `node.exe` process holds `quarry.db` locks.

## 4. Release Workflow
1. Bump version in `package.json` (or run `npm run release:patch|minor|major`).
2. Push tag `vX.Y.Z` -> `.github/workflows/release.yml` runs on `windows-latest`, pre-creates a **Draft** release, runs `npm run electron:publish` (`"releaseType": "draft"`), ensures `.blockmap` upload, asserts `latest.yml` presence, and finalizes with `gh release edit --draft=false`.
3. See [[AUTO_UPDATE]] for the planned 4-stage `MBM-Quarry-ERP-updates` public-installer / private-code repository split (`P7.2`–`P7.3`).

## 5. Auto-Updater (Active — D-011)
1. `electron-updater` checks GitHub Releases via `desktop/main.js` (`autoDownload = false`, `autoInstallOnAppQuit = true`).
2. `install-update` invokes a pre-update database backup before restarting to apply the NSIS installer.
3. `%APPDATA%\MBM Quarry V2\quarry.db` remains untouched across upgrades.

## 6. Backup Strategy & Disaster Recovery
- **Local Backup**:
  - `72dbe5c` used `fs.copyFileSync` (not WAL-safe).
  - `c881066` (`FULL66`) uses SQLite `VACUUM INTO` via `/api/database/backup-snapshot` (gated by `x-mbm-backup-token`) writing valid `.sqlite` snapshots to `Documents\MBM-Backups`.
  - Factory Reset (`P2.2`) must fall back to atomic `quarry.db` + `quarry.db-wal` + `quarry.db-shm` copy before wiping if `nextProcess` is unreachable.
- **Export / Import**: `/api/database/export` and `/api/database/import` are gated by `requireControlActor` on `c881066`.
- **Disaster Recovery**: Install the NSIS package on the replacement Windows PC, provision DPAPI `MBM_SYNC_*` credentials (`P2.6`), and restore from the latest `.sqlite` backup **or** pull-sync from Supabase `MBM1`.

## 7. Supabase `MBM1` Setup & `503 PGRST002` Recovery Prereqs (Nov 2026)
> [!NOTE]
> Legacy root scripts `supabase_schema.sql` and `supabase_rls_policies.sql` are **obsolete**. Cloud DDL lives in `supabase/migrations/`, hardened by the **Nov 10 (`9gz`–`9hr`) security baseline**:
> - **36 public tables / 417 columns / 6 views / 5 RPCs** (`33` core tables + `3` Q2 `website_*` RLS tables).
> - **36/36 RLS enabled**, `0` privileges for `PUBLIC` / `anon`.
> - Technical sync user `mbm-desktop-sync@mbm.invalid` (UID `b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) restricted to 31 allowed sync tables (excluding `roles`, `sync_state`, `global_settings.admin_pin`/`delete_pin`) + `SECURITY INVOKER` `apply_outbox_event` / `apply_party_outbox_event`.

**Current Blocker & Recovery Prerequisites (`[[REMEDIATION_PLAN_2026_11]]` `P1.2`–`P1.5`)**:
1. Supabase REST Data API currently returns **`503 PGRST002`** (`Enable Data API = false` since Nov 10 `9gn` containment).
2. **Before re-enabling Data API** in Supabase Dashboard -> Project Settings -> Data API, verify via read-only SQL that all 36 `public` tables have `rowsecurity = true` and `0` `anon` grants.
3. Re-enable Data API (`public` schema only), run `NOTIFY pgrst, 'reload schema';`, and verify `anon` receives `401`/`403` (never `200` and never `503 PGRST002`).
4. Provision owner Auth accounts (`VIJAI`, `AJAI` alongside `JUDAH`) and insert all **3** active rows in `public.website_approver_principals` before deploying `MBM-Owner-Dashboard @ 7038ab0`.
