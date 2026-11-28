---
type: adr
last_updated: 2026-11-26
---
# ADR-004: Desktop Packaging and Deployment

## Context
Quarry office staff require a reliable offline-first Windows desktop application (`MBM Quarry V2`), while owners require remote visibility and approval capability without installing the desktop ERP. November 2026 audits uncovered a packaging break on `repair/review-mbm-2026-11-10` (`86931b0`/`c881066`), lifecycle gaps in `desktop/main.js`, public exposure of historical `local.db`/PINs in the public `MBM-Quarry-ERP` repository, and divergence in `MBM-Owner-Dashboard` (`cee3e40` live vs `7038ab0` review).

## Decision
We architect application delivery, runtime credentials, and remote owner access as follows:

- **D-005 & D-006: Electron + Next.js Standalone with Strict Data–Code Separation**:
  - Packaged Windows NSIS builds (`package.json: "main": "desktop/main.js"`) install app binaries cleanly while persisting business data in `app.getPath("userData")/quarry.db` (`%APPDATA%\MBM Quarry V2\quarry.db`).
  - **No Bundled DB or `.env.production` (`D-020`, `P2.1`–`P2.2`)**: `package.json` `extraResources` and `desktop/main.js` MUST NOT bundle or copy `prisma/local.db` or `.env.production` (remediating the `86931b0` packaging break). Clean installs create a fresh `quarry.db` via `initializeDatabase(prisma)` (`001`–`008`+ migrations + `verifySchemaSync` all-column gate) and store `MBM_SYNC_*` credentials via Windows DPAPI (`safeStorage` -> `sync-credentials.enc`, `P2.6`).
  - **Lifecycle & Backup Safety (`P2.2`)**: `desktop/main.js` uses WAL-safe `VACUUM INTO` backups (`FULL66` via `/api/database/backup-snapshot` with `x-mbm-backup-token`, plus atomic `quarry.db`/`-wal`/`-shm` copy fallback on Factory Reset behind two-step confirmation), `'second-instance'` focus handling, and async `stopNextProcess()` quiescence before exit/relaunch.
- **D-011 & D-023: Preserved `electron-updater` Pipeline + 4-Stage `MBM-Quarry-ERP-updates` Split**:
  - The `electron-updater` IPC contract (`check-updates`, `download-update`, `install-update`, `autoDownload = false`), `"releaseType": "draft"`, `.blockmap` upload, and `latest.yml` gate in `.github/workflows/release.yml` are **preserved (`do-not-touch`)**.
  - Publish target transitions in 4 stages (`P7.2`–`P7.3`) from `judahwilson-v/MBM-Quarry-ERP` to a dedicated public artifact-only repository (`judahwilson-v/MBM-Quarry-ERP-updates`) so `MBM-Quarry-ERP` can be flipped **private**.
- **D-012: Separated Owner Dashboard (`MBM-Owner-Dashboard` @ `7038ab0+`)**:
  - Kept as a separate Next.js web app on Vercel (`https://mbm-owner-dashboard.vercel.app`), never merged into the Electron ERP.
  - Review branch `7038ab0` replaces legacy email login and broken `cee3e40` reads with `JUDAH`/`VIJAI`/`AJAI` username login (`MBM_OWNER_LOGIN_BINDINGS`), 5 `security_barrier` `website_*` views, `/approvals` Q2 queue write-back (`submit_change_request_decision`), `/api/owner/session` & `/api/owner/dashboard` Bearer APIs, and closed `/customer/*` routes (deployed in Phase `P5` after closing 5 remaining minor gaps).
- **D-014: Consolidated Settings Hierarchy**:
  - Diagnostics, backup, sync tools, user logs, and export settings remain united under `/settings/*` (`src/app/settings/layout.tsx`).

## Consequences
- Clean Windows installers contain zero bundled databases, secrets, or private vehicle directories (`G-06`).
- Existing Windows quarry installations upgrade automatically via `electron-updater` without losing `%APPDATA%` data (`GEMINI.md`) and seamlessly bridge to `MBM-Quarry-ERP-updates` before source repository privatization.
- Owners manage approvals and remote metrics from `MBM-Owner-Dashboard` (`7038ab0+`) while `Mbm-android-app` remains deferred to Stage 2 (`Phase 8`) until `ANDROID-ANON` (`8bb150d1`) is replaced (`D-024`).

## Immutability Rules
- The Owner Dashboard must never be merged into the Electron ERP codebase.
- `prisma/local.db`, `.env.production`, and private fleet/party lists must never appear in `extraResources` or public repositories.
- The `electron-updater` draft-first release mechanism must remain intact across the `MBM-Quarry-ERP-updates` repo split (`REMEDIATION_PLAN_2026_11` §2.2).
