---
type: handoff
project_version: "2.4.8"
development_version: "2.5.0-prep (Phases 2-5 complete, P6.1 code verified)"
status: "PHASE_7_STAGE_2_READY_FOR_BUILD"
last_updated: "2026-11-28"
blocking_issues: 2
session_checkpoint: "[[CHECKPOINT_2026_11_28_C]]"
---

# MBM Quarry ERP — Project State

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[DATABASE_MAP]] · [[KNOWN_BUGS]] · [[DECISION_LOG]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[MODULE_INDEX]] · [[RELEASE_NOTES]]

## Current State

- **Active Branch (`e:\project\MBM1`)**: `remediation/v2.5-release-prep` (reconciled atop `c881066` + Nov 13 ZIP + Phases 2–4 + P6.1 website approval bridge wiring). Pushed to GitHub (`P0.2` PAT provided).
- **Published GitHub Release (`main`)**: `v2.4.8` @ `72dbe5cff5ca1fd0cfe2830d7ac0e0c4df9839b7` (`2026-08-28`, public repository `judahwilson-v/MBM-Quarry-ERP`) — untouched until Phase 7 release & 4-stage `MBM-Quarry-ERP-updates` repo split.
- **Desktop ERP Remediation Progress (Phases 2–4 + P6.1)**:
  - **Phase 2 (`P2.1`–`P2.6`)**: Packaging decoupled from bundled DB/credentials (`scripts/build-app.js` uses temp prerender DB; `scripts/copy-prisma-engine.js` strips `.next/standalone/.env*` and `*.db*`; `scripts/validate-build.js` scans both `.next/standalone` & `release-v2`); Windows DPAPI `safeStorage` credential provisioning + `desktop/main.js` lifecycle/taskkill cleanup (`stopNextProcess`) + per-boot `MBM_SETUP_BOOT_TOKEN` commissioning wizard (`/setup`); `prisma.ts` `WAL` + `busy_timeout = 5000` (`$queryRawUnsafe` fix for Prisma 6.19.3).
  - **Phase 3 (`P3.1`–`P3.7`)**: Weighbridge guards/bounded queue (`P3.1`); atomic `getReportData()` & HTML Print View (`P3.2`); integer-paise `getPartySummary` CTE + `customerAdvance` (`P3.3`, `R5-02`); functional `FleetPage` & `fleet.ts` (`P3.4`); additive migration `009_sale_void_and_actor_audit.ts` + Supabase migration `supabase/migrations/20261128000000_phase3_void_actor_site_lock.sql` + `R5-01` archival + `R5-03` `3b`/`3c` `VOID` & `REFUND`/`ADVANCE` + `R5-07` DayBook/Employee/auth persistent lockouts + F04 immutable expense supersession (`P3.5`); protected 1..100 Book/Slip & 29/29 `legacy` `F09` posture (`P3.6`); `verifyQuarrySiteLock()` single-quarry sync handshake guard (`P3.7`, `R5-09`).
  - **Phase 4 (`P4.1`–`P4.3`) & P6.1 Bridge**: Verified locally (`npm run verify:all` & `npm run phase2:verify`..`phase7:verify`) — `tsc --noEmit` (0 errors), `next lint` (0 errors, 2 upstream `exhaustive-deps` warnings), `72` Vitest test files / `437` tests across core + isolated sub-suites (incl. `migration-001-to-009.test.ts` upgrading populated pre-v9 DBs and `p61-sync-integration.test.ts` testing `syncWebsiteApprovals()` / `pollWebsiteApprovals()` / `MBM_WEBSITE_BRIDGE_ENABLED=false`), `5` standalone `tsx` unit scripts, `next build` (`38` routes), `validate-build.js`, and hardened `.github/workflows/ci.yml`.
    - *Platform scope notes*: On Windows, POSIX-only symlink/chmod/fd crash suites (`tests/backup-restore` symlink/crash specs and `tests/restore-control` chmod/fd specs) are skipped in `scripts/run-test-suites.mjs` in favor of the Linux POSIX CI path (`restore-retained-client.test.ts` `6/6` + `restore-control/foundation.test.ts` `5/5` + `phase3:verify` + `phase7:verify` pass on Windows); `tests/sync-diagnostic/process-bootstrap.test.ts` is excluded because external `first-run-child.ts` was never committed to git.
- **Supabase Backend (`MBM1` / `slgkzhchczgvfhryejqu`)**: Data API **RE-ENABLED** (`503 PGRST002` resolved). Live Postgres checks confirm `36/36` public tables have RLS enabled, `0` `anon`/`PUBLIC` privileges, and all `20261128000000` Phase 3 columns + column-level `global_settings` grants (protecting `admin_pin`/`delete_pin`) are applied. `website_approver_principals` populated with `JUDAH` (`be314394-5b09-430a-b1cb-27293348d852`, `judahvijai@gmail.com`), `VIJAI` (`5eeee6b2-81f6-47c8-9bfa-8e3c011c94ea`, `vijai@mbm.com` — **CONFIRMED ✅** `email_confirmed_at = 2026-11-28T17:53:35Z`), and `AJAI` (`d64f3905-96de-4b31-b7f4-b5562262351f`, `ajai@mbm.com` — confirmed). All 4 auth users confirmed. Live `anon` HTTP matrix returns 100% `401`/`403`. Owner JWT (`vijai@mbm.com`) tested: login OK, `vehicles`/`expenses`/`employees`/`day_books`/`parties`/`website_*` → 200, `global_settings` → 403 (column ACL working). `ajai@mbm.com` login OK.
- **Owner Dashboard (`MBM-Owner-Dashboard`)**: PR #1 (`repair/review-mbm-2026-11-10` → `main`) **squash-merged** @ `1e67e34` on GitHub. Vercel env vars set: `NEXT_PUBLIC_SUPABASE_URL` (Production + Preview), `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Production + Preview), `MBM_OWNER_LOGIN_BINDINGS` (Production + Preview). Vercel auto-deploy triggered on merge to `main`. P5.1–P5.3 **COMPLETE**.
- **Android App (`Mbm-android-app`)**: Public `8bb150d1` remains unsafe (`ANDROID-ANON`); deferred to Stage 2 / Phase 8 (`R5-10`, `D-024`).

---

## Execution Board (`28 Nov 2026`)

| Step / Phase | Status | Notes |
|--------------|--------|-------|
| P0.1 — Google Drive `BusinessPrivate` lockdown | ✅ DONE | Verified unauthenticated GET to `BusinessPrivate` (`18uU1Y8A...`) returns `302` to `accounts.google.com/ServiceLogin` |
| P0.2 — GitHub PAT rotation & branch push | ✅ DONE | Working PAT verified (`judahwilson-v`); pushed both `MBM-Owner-Dashboard` & `MBM-Quarry-ERP` branches |
| P0.3, P0.5 — Archive & Branch reconciliation | ✅ DONE | Stashed original workspace, created `remediation/v2.5-release-prep`, applied Nov 13 ZIP & docs |
| P1.1 — R5 owner sign-off & `D-021`..`D-026` | ✅ DONE | All 10 R5 decisions ratified (`R5-04` 5% GST retains `PENDING ACCOUNTANT APPROVAL`) |
| P1.2 — Re-enable Supabase Data API (`503 PGRST002`) | ✅ DONE | Data API ON; `anon` blocked (`401`/`403`) on all 36 tables, 6 views, 6 RPCs |
| P1.3 — Supabase SQL & Phase 3 schema parity | ✅ DONE | `20261128000000` SQL applied; `quarry_site_id = 'palakkad-main'`; `global_settings` safe column ACLs verified |
| P1.4 — Owner Auth + `website_approver_principals` | ✅ DONE | All 4 auth users confirmed (`vijai@mbm.com` confirmed `2026-11-28T17:53:35Z`); 3 principals active |
| P1.5 — Live Supabase HTTP allowed/denied matrix | ✅ DONE | `anon` 100% denied; Owner JWT (`vijai`/`ajai`) login+access verified; `global_settings` column ACL 403 ✅ |
| Phase 2 (`P2.1`–`P2.6`) — Packaging, WAL, DPAPI, Commissioning | ✅ CODE VERIFIED | `build-app.js`, `validate-build.js`, `prisma.ts` WAL+`busy_timeout`, Electron DPAPI |
| Phase 3 (`P3.1`–`P3.7`) — Policy, Financial, Fleet, Site Lock | ✅ CODE VERIFIED | `72` files / `437` tests pass locally; pending live Supabase sync check in P6.2 |
| Phase 4 (`P4.1`–`P4.3`) — Unified Test Runner & CI | ✅ CODE VERIFIED | `npm run verify:all` & `phase2..7` pass locally; CI workflow triggered on push |
| Phase 5 — `MBM-Owner-Dashboard` -> `main` | ✅ DONE | P5.1 code, P5.2 Vercel env vars, P5.3 PR #1 squash-merged `1e67e34`; Vercel auto-deploy triggered |
| Phase 6 (`P6.1`) — Desktop approval bridge wiring | ✅ CODE VERIFIED | `syncWebsiteApprovals` / `pollWebsiteApprovals` wired & mocked (`45/45` bridge tests); P6.2/P6.3 await P5.3 & `MBM_SYNC_*` |
| Phase 7 — `MBM-Quarry-ERP-updates` 4-Stage Split & Cutover | 🟡 P7.2 STAGE 1-2 DONE | `MBM-Quarry-ERP-updates` repo created; `release.yml` dual-publish + `UPDATES_REPO_TOKEN` secret set; `P7.1` build needs spare Windows PC |
| Phase 8 — Android V4 (`Stage 2`) | ⏸️ DEFERRED POST-LAUNCH | Per `R5-10` / `D-024` |

---

## Remaining Owner Manual Blockers & Warnings
1. **🔑 `MBM_SYNC_*` & Owner Passwords (for `P6.2`)**: For desktop commissioning (`/setup` DPAPI store) and live sync/bridge verification, supply `mbm-desktop-sync@mbm.invalid` password & owner credentials.
2. **💻 Spare Windows PC & Accountant Sign-off (`P7.1` / `R5-04`)**: Clean Windows VM/PC needed for NSIS installer & 4-stage `MBM-Quarry-ERP-updates` test (`P7.1`–`P7.3`), Palakkad PC cutover (`P7.4`), and written accountant confirmation on `5%` GST (`R5-04`) before production invoicing.

## Completed Security Actions (28 Nov 2026 Session B)
- ✅ `vijai@mbm.com` password changed from `654321` to secure password (old password verified rejected, new password verified working on both Supabase Auth and Owner Dashboard `/api/owner/session`)
- ✅ Vercel Production `MBM_OWNER_LOGIN_BINDINGS` verified via 6-digit OTP from `judahvijai@gmail.com` — exact match confirmed
- ✅ Vercel Production `NEXT_PUBLIC_SUPABASE_URL` verified via OTP — exact match (`https://slgkzhchczgvfhryejqu.supabase.co`)
- ✅ `UPDATES_REPO_TOKEN` GitHub Actions secret set on `MBM-Quarry-ERP` for cross-repo release publishing
- ⚠️ GitHub PAT (`ghp_eEMY...`) still needs rotation/scoping after repo split complete

> **Environment Reminders**: MinGit portable at `C:\Users\User\AppData\Local\MinGit\cmd` (`$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`). PowerShell ExecutionPolicy blocks `npm.ps1` — use `cmd /c "npm ..."`. Local stray `prisma/local.db*` and `.env*` inside `.next/standalone` must remain absent (`scripts/validate-build.js`).
