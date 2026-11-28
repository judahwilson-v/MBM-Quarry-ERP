---
type: handoff
project_version: "2.4.8"
development_version: "2.5.0-prep (Phases 2-4 code & CI verified locally)"
status: "PHASE_4_COMPLETE_BLOCKED_ON_OWNER_ACTIONS"
last_updated: "2026-11-28"
blocking_issues: 5
session_checkpoint: "[[CHECKPOINT_2026_11_28]]"
---

# MBM Quarry ERP — Project State

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[DATABASE_MAP]] · [[KNOWN_BUGS]] · [[DECISION_LOG]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[MODULE_INDEX]] · [[RELEASE_NOTES]]

## Current State

- **Active Branch (`e:\project\MBM1`)**: `remediation/v2.5-release-prep` (reconciled atop `c881066` + Nov 13 ZIP `src/lib/bootstrap.ts` + Phases 2, 3, and 4 remediation work). **Not pushed to GitHub yet** (`P0.2` GitHub PAT rotation needed).
- **Published GitHub Release (`main`)**: `v2.4.8` @ `72dbe5cff5ca1fd0cfe2830d7ac0e0c4df9839b7` (`2026-08-28`, public repository `judahwilson-v/MBM-Quarry-ERP`) — untouched until Phase 7 release & 4-stage `MBM-Quarry-ERP-updates` repo split.
- **Desktop ERP Remediation Progress (Phases 2–4)**:
  - **Phase 2 (`P2.1`–`P2.6`)**: Packaging decoupled from bundled DB/credentials (`scripts/build-app.js` uses temp prerender DB; `scripts/copy-prisma-engine.js` strips `.next/standalone/.env*` and `*.db*`; `scripts/validate-build.js` scans both `.next/standalone` & `release-v2`); Windows DPAPI `safeStorage` credential provisioning + `desktop/main.js` lifecycle/taskkill cleanup (`stopNextProcess`) + per-boot `MBM_SETUP_BOOT_TOKEN` commissioning wizard (`/setup`); `prisma.ts` `WAL` + `busy_timeout = 5000` (`$queryRawUnsafe` fix for Prisma 6.19.3).
  - **Phase 3 (`P3.1`–`P3.7`)**: Weighbridge guards/bounded queue (`P3.1`); atomic `getReportData()` & HTML Print View (`P3.2`); integer-paise `getPartySummary` CTE + `customerAdvance` (`P3.3`, `R5-02`); functional `FleetPage` & `fleet.ts` (`P3.4`); additive migration `009_sale_void_and_actor_audit.ts` + Supabase migration `supabase/migrations/20261128000000_phase3_void_actor_site_lock.sql` + `R5-01` archival + `R5-03` `3b`/`3c` `VOID` & `REFUND`/`ADVANCE` + `R5-07` DayBook/Employee/auth persistent lockouts + F04 immutable expense supersession (`P3.5`); protected 1..100 Book/Slip & 29/29 `legacy` `F09` posture (`P3.6`); `verifyQuarrySiteLock()` single-quarry sync handshake guard (`P3.7`, `R5-09`).
  - **Phase 4 (`P4.1`–`P4.3`)**: Verified locally (`npm run verify:all` & `npm run phase2:verify`..`phase7:verify`) — `tsc --noEmit` (0 errors), `next lint` (0 errors, 2 upstream `exhaustive-deps` warnings), `71` Vitest test files / `434` tests across core + isolated sub-suites (incl. `migration-001-to-009.test.ts` upgrading populated pre-v9 DBs), `5` standalone `tsx` unit scripts, `next build` (`38` routes), `validate-build.js`, and hardened `.github/workflows/ci.yml`.
    - *Platform scope notes*: On Windows, POSIX-only symlink/chmod/fd crash suites (`tests/backup-restore` symlink/crash specs and `tests/restore-control` chmod/fd specs) are skipped in `scripts/run-test-suites.mjs` in favor of the Linux POSIX CI path (`restore-retained-client.test.ts` `6/6` + `restore-control/foundation.test.ts` `5/5` + `phase3:verify` `5/5` + `phase7:verify` pass on Windows); `tests/sync-diagnostic/process-bootstrap.test.ts` is excluded because external `first-run-child.ts` was never committed to git.
- **Supabase Backend (`MBM1` / `slgkzhchczgvfhryejqu`)**: `503 PGRST002` Data API & `VIJAI`/`AJAI` provisioning still await owner action (`P1.2`–`P1.5`). Once restored, run `supabase/migrations/20261128000000_phase3_void_actor_site_lock.sql` and set `public.global_settings(id='default').quarry_site_id = 'palakkad-main'`.
- **Owner Dashboard (`MBM-Owner-Dashboard`)**: Local clone at `e:\project\mbm-dashboard` on branch `repair/review-mbm-2026-11-10` @ `1bc5351` (P5.1 gap closure atop `7038ab0`). Live Vercel still serves `cee3e40`; P5.2 (Vercel env vars) and P5.3 (merge to `main`) await `P0.2` & `P1.2`–`P1.5`.
- **Android App (`Mbm-android-app`)**: Public `8bb150d1` remains unsafe (`ANDROID-ANON`); deferred to Stage 2 / Phase 8 (`R5-10`, `D-024`).

---

## Execution Board (`28 Nov 2026`)

| Step / Phase | Status | Notes |
|--------------|--------|-------|
| P0.1 — Google Drive `BusinessPrivate` lockdown | 🔴 OWNER ACTION NEEDED | Remove public link sharing on `BusinessPrivate` (`18uU1Y8A...`) |
| P0.2 — GitHub PAT rotation | 🔴 OWNER ACTION NEEDED | Revoke expired Nov 10 PAT and issue scoped replacement before pushing branches |
| P0.3, P0.5 — Archive & Branch reconciliation | ✅ DONE | Stashed original workspace, created `remediation/v2.5-release-prep`, applied Nov 13 ZIP & docs |
| P1.1 — R5 owner sign-off & `D-021`..`D-026` | ✅ DONE | All 10 R5 decisions ratified (`R5-04` 5% GST retains `PENDING ACCOUNTANT APPROVAL`) |
| P1.2 — Re-enable Supabase Data API (`503 PGRST002`) | 🔴 OWNER ACTION NEEDED | Verify RLS `36/36` + `0` `anon` grants in SQL Editor, then re-enable Data API |
| P1.3, P1.4, P1.5 — SQL/Auth owners + HTTP matrix | 🔲 BLOCKED BY P1.2 | Provision `VIJAI`/`AJAI`, insert 3 `website_approver_principals`, apply `20261128000000` SQL |
| Phase 2 (`P2.1`–`P2.6`) — Packaging, WAL, DPAPI, Commissioning | ✅ CODE VERIFIED | `build-app.js`, `validate-build.js`, `prisma.ts` WAL+`busy_timeout`, Electron DPAPI |
| Phase 3 (`P3.1`–`P3.7`) — Policy, Financial, Fleet, Site Lock | ✅ CODE VERIFIED | `71` files / `434` tests pass locally; pending live Supabase sync check in P6 |
| Phase 4 (`P4.1`–`P4.3`) — Unified Test Runner & CI | ✅ CODE VERIFIED | `npm run verify:all` & `phase2..7` pass locally; CI workflow ready on push |
| Phase 5 — `MBM-Owner-Dashboard` (`7038ab0`) -> `main` | 🟡 P5.1 DONE / P5.2–P5.3 BLOCKED | P5.1: 5 code gaps closed @ `1bc5351` (`e:\project\mbm-dashboard`); P5.2 Vercel env vars + P5.3 promotion blocked on P0.2/P1.5 |
| Phase 6 — Palakkad Cutover, `99` Vehicles CSV, Live Sync | 🔲 AFTER PHASE 5 | Clean dummy data after backup, commission `JUDAH`/`VIJAI`/`AJAI`/`EMP1`/`EMP2` |
| Phase 7 — `MBM-Quarry-ERP-updates` 4-Stage Split & Release | 🔲 AFTER PHASE 6 | Verify VM update from public updates repo BEFORE making `MBM-Quarry-ERP` private |
| Phase 8 — Android V4 (`Stage 2`) | ⏸️ DEFERRED POST-LAUNCH | Per `R5-10` / `D-024` |

---

## Remaining Owner Manual Blockers & Warnings
1. **🔴 P0.1 Drive Lockdown**: Restrict `BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) on Google Drive.
2. **🔴 P0.2 GitHub PAT**: Rotate expired PAT so agent/owner can push `remediation/v2.5-release-prep` and trigger GitHub Actions CI.
3. **🔴 P1.2–P1.4 Supabase**: Re-enable Data API (`503 PGRST002`), provision `VIJAI` & `AJAI` Auth users, populate `website_approver_principals`, and run `supabase/migrations/20261128000000_phase3_void_actor_site_lock.sql` setting `quarry_site_id = 'palakkad-main'`.
4. **⚠️ R5-04 Legal Tax Sign-off**: Provisional 5% intra-state GST (2.5% CGST + 2.5% SGST) requires formal accountant confirmation before production invoicing.

> **Environment Reminders**: MinGit portable at `C:\Users\User\AppData\Local\MinGit\cmd` (`$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`). PowerShell ExecutionPolicy blocks `npm.ps1` — use `cmd /c "npm ..."`. Local stray `prisma/local.db*` and `.env*` inside `.next/standalone` must remain absent (`scripts/validate-build.js`).
