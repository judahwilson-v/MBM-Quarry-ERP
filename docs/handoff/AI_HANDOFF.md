---
type: handoff
project_version: "2.4.8"
development_version: "2.4.9 (uncommitted local) / 2.5.0-prep (remediation target)"
status: "PHASE_0_IN_PROGRESS"
last_updated: "2026-11-28"
blocking_issues: 14
session_checkpoint: "[[CHECKPOINT_2026_11_28]]"
---

# MBM Quarry ERP — Project State

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[DATABASE_MAP]] · [[KNOWN_BUGS]] · [[DECISION_LOG]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[MODULE_INDEX]] · [[RELEASE_NOTES]]

## Current State

- **Published GitHub Release (`main`)**: `v2.4.8` @ `72dbe5cff5ca1fd0cfe2830d7ac0e0c4df9839b7` (`2026-08-28`, public repository `judahwilson-v/MBM-Quarry-ERP`)
- **Local Workspace (`e:\project\MBM1`)**: Checked out on `main` (`72dbe5c`) + uncommitted `2026-08-29` `v2.4.9` edits (`package.json`, `VERSION`, `WeighbridgeTicket` removed from `PULL_ORDER` & `DIRECT_PUSH_MODELS` in `src/lib/sync/sync-config.ts`, generated artifacts) + `2026-11-10` docs + `2026-11-13` `ai transfer/` ZIP. **`npx vitest run` currently FAILS** on `tests/sync-completeness.test.ts:30`.
- **GitHub Review Branch (`repair/review-mbm-2026-11-10`)**: `c881066545b3a7675c47fd9615baee52837946d4` (`2026-11-16`, 72 commits ahead of `main`; last code commit `61ad321` on `2026-11-13` + 33 `docs/DEVELOPMENT_LOG.md`-only commits). **Not merged locally or released.**
- **Unpublished Local Candidates**:
  - **Nov 13 ZIP** (`e:\project\MBM1\ai transfer\MBM_Unpublished_Local_Changes_20261113.zip`, `23,306` B, 4 files atop `61ad321`): `src/lib/bootstrap.ts` (38-model / 382-column `verifySchemaSync` + empty private arrays) and 3 test files.
  - **Nov 16 11-File Candidate + 4-File Test Runner** (`33,651` B + `3,734` B, referenced in Nov 26 Status Report `1pdc68rh...` & `c881066` `docs/DEVELOPMENT_LOG.md`): **NOT pushed to GitHub and NOT present in `e:\project\MBM1\ai transfer\`**.
- **Owner Dashboard (`MBM-Owner-Dashboard`)**: Live production on Vercel (`https://mbm-owner-dashboard.vercel.app`) still serves `cee3e40` (`2026-08-19`, suffering `WS-01`–`WS-04` / `F13`); review branch `repair/review-mbm-2026-11-10` (`7038ab0`, `2026-11-12`) fixes core issues and adds username login + Q2 `/approvals` + `/api/owner/*`, but is **NOT deployed** (`vercel.json` disables auto-deploy) and retains 5 minor code gaps.
- **Android App (`Mbm-android-app`)**: Public `main` @ `8bb150d1` (`2026-06-30`) has `ANDROID-ANON` (hardcoded `ANON_KEY`, 7 direct `rest/v1/*` GETs, `Locale.US` `$`, placeholders). Private Nov 10 V4 native auth archive exists only in Google Drive `CurrentWork` (`1-y_4Vzx5l...`), **unpublished and untested**.
- **Supabase Backend (`MBM1` / `slgkzhchczgvfhryejqu`)**: Hardened on 10 Nov 2026 via 6 committed provider mutations (`9gz`–`9hr`: 36 tables / 417 columns / 6 views / 5 RPCs, RLS enabled on all 36 tables, `0` anon grants, technical sync user `mbm-desktop-sync@mbm.invalid` [`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`]), **but REST Data API still returns `503 PGRST002`**, `website_approver_principals` has `0` rows, and `VIJAI`/`AJAI` Auth accounts are unprovisioned.
- **Google Drive Exposure**: `BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) inherits public root sharing from `1_iqg2F2uyoyWr3lEnBy4hHl8iGnhKUnY` and returns HTTP `200` anonymously (exposing 10 private items including 3 vehicle CSV/audit files and 4 daybook/gatepass JPGs).
- **Status**: `PAUSED / REMEDIATION_REQUIRED` — governed by [[REMEDIATION_PLAN_2026_11]].

---

## Ecosystem Snapshot Status

| Surface / Subsystem | Baseline / Branch | Verified Status (26 Nov 2026) |
|:--------------------|:------------------|:------------------------------|
| Desktop ERP — Public `main` (`v2.4.8`) | `72dbe5c` | ❌ Contains `ISS-01`–`ISS-12`, `F03`–`F14`, `T21`, bundled `local.db`/`.env.production`, 101 real vehicles, `8888`/`7711` PINs, active `purgeNonGstSales`, active cloud purge |
| Desktop ERP — Local `e:\project\MBM1` | `72dbe5c` + uncommitted `v2.4.9` | ❌ Lacks `c881066` fixes & `006`–`008` migrations; `npx vitest run` **FAILS** (`tests/sync-completeness.test.ts:30`) |
| Desktop ERP — Review Branch | `repair/review-mbm-2026-11-10` @ `c881066` (`61ad321`) | ⚠️ Fixes `ISS-01`–`09`, `ISS-12`, `F03`, `F05`, `F07`, `F08a`, `VACUUM INTO`, `/api/test-sync` `410`; **breaks packaging** (`package.json` `extraResources` & `desktop/main.js` still require deleted `local.db`/`.env.production`); missing `prisma.ts` `busy_timeout`/WAL, `verifySchemaSync` all-col gate, prod enrollment UI, weighbridge guards, `FleetPage`, Report Print formatting, `getReportData` snapshot atomicity, `/api/test` retirement |
| Desktop ERP — Nov 13 / Nov 16 Candidates | Nov 13 ZIP (4 files) / Nov 16 (11 files + runner) | ⚠️ Nov 13 ZIP adds 38-model `verifySchemaSync`; Nov 16 candidate adds bounded/unguarded-queue weighbridge & `party-summary.ts` CTE **but is unpublished & absent locally** |
| Supabase `MBM1` (`slgkzhchczgvfhryejqu`) | Direct SQL + `9gz`–`9hr` | ❌ **REST API `503 PGRST002`**; `36` RLS tables verified via SQL, `0` `website_approver_principals` rows, `0` Auth accounts for Vijai/Ajai |
| Owner Dashboard (`MBM-Owner-Dashboard`) | Live `cee3e40` vs Review `7038ab0` | ⚠️ Live `cee3e40` broken (`WS-01`–`WS-04`); `7038ab0` fixes core gaps **but is undeployed** and has 5 minor gaps + missing `MBM_OWNER_LOGIN_BINDINGS` |
| Android App (`Mbm-android-app`) | Public `8bb150d1` vs Private V4 | ❌ Public `8bb150d1` unsafe (`ANDROID-ANON`); private V4 unpublished & untested; **deferred to Stage 2 / Phase 8** |
| Google Drive & GitHub Security | Root `1_iqg2F2...` / PAT / Public Repo | ❌ `BusinessPrivate` publicly readable (`200`); Nov 10 PAT expiry check needed; `MBM-Quarry-ERP-updates` 4-stage split pending |
| Outbox Delivery Cutover (`F09`) | `delivery-gate.ts` / `cutover-manifest.ts` | ⏸️ Intentionally held in `"legacy"` mode (`5` `MIGRATED` / `24` `DEFERRED`; in-memory `{}` defaults all 29 models to `"legacy"`) |
| Test Suite & CI (`ci.yml`, `vitest.config.mts`) | Local + GitHub Actions | ❌ `vitest.config.mts` covers 2 files only; `ci.yml` triggers only on `main` and ignores 20+ isolated suites & Nov 16 67-test runner |

---

## Active Blockers (`14` Tracked Remediation Gates)

1. **Supabase `503 PGRST002` & Unverified Live HTTP Matrix (`R4-01`, `R4-02`)**: Data API remains unavailable; `anon` vs `mbm-desktop-sync` vs owner JWT REST/RPC verification is blocked.
2. **Four-Snapshot Code Divergence & Missing Nov 16 Archives (`R4-04`)**: Local `e:\project\MBM1` (`72dbe5c` + `v2.4.9`), GitHub `c881066`, Nov 13 ZIP, and unpublished/absent Nov 16 11-file candidate (`33,651` B + `3,734` B runner) must be reconciled cleanly.
3. **Broken Baseline Test & CI Blind Spots**: Local `npx vitest run` fails (`tests/sync-completeness.test.ts:30`); `vitest.config.mts` runs only 2 files; `ci.yml` ignores `repair/*`, `tsc`, `lint`, `prisma validate`, and isolated suites.
4. **Windows Packaging Break & `desktop/main.js` Lifecycle**: `86931b0` deleted `prisma/local.db` and `.env.production`, breaking `package.json:116-123` `extraResources` (`validate-build.js` fails) and `desktop/main.js` initial-boot DB copy, Factory Reset, and Startup Health Check; `'second-instance'` and async `nextProcess` shutdown quiescence are also missing.
5. **Missing Windows Runtime `MBM_SYNC_*` Delivery**: Once `.env.production` is excluded, `MBM_SYNC_USERNAME`, `MBM_SYNC_PASSWORD`, and `MBM_SYNC_USER_ID` need secure runtime DPAPI (`safeStorage`) provisioning without hitting `requireControlActor` deadlock.
6. **Production First-Run Enrollment Deadlock & Auth/Audit Gaps (`F10`, `/api/test`)**: `c881066` has no production UI/action to bind `CONTROL_PRINCIPAL_KEY` or enroll `EMP1`/`EMP2`; lockouts in `src/app/actions/auth.ts` are in-memory; `src/app/api/test/route.ts` is an unauthenticated `GET` calling `listVehicles()`; `9bu` `F-4` warn-only catches and missing DayBook opening / EmployeeLedger / Weighbridge audits remain.
7. **Undeployed Owner Dashboard (`7038ab0`) & Missing Owner Provisioning (`R4-03`, `WS-01`–`WS-04`)**: Live Vercel serves broken `cee3e40`; `7038ab0` needs 5 minor fixes, `MBM_OWNER_LOGIN_BINDINGS`, `VIJAI`/`AJAI` Supabase Auth accounts, and 3 `website_approver_principals` rows.
8. **Unwired Q2 Approval Bridge & `DELETE` Apply (`F06`)**: `src/lib/website/provider-adapter.ts` and `decision-bridge.ts` are not wired into `auto-sync.ts`/`reconnect-delivery.ts`; approved `DELETE` change requests refuse apply (`"not implemented"`).
9. **SQLite Concurrency & Snapshot Consistency (`ISS-10`, `getReportData`)**: `src/lib/prisma.ts` sets no `PRAGMA busy_timeout` / `WAL` / `connection_limit=1`; `c881066` `weighbridge.ts` lacks concurrency queue/guards (and Nov 16 queue is unbounded); `getReportData()` 8-way `Promise.all` tears across concurrent writes (`17.50` vs `122.50`).
10. **Placeholder UI & Broken Reporting Modules**: `FleetPage` (`src/components/modules/fleet-page.tsx`) is a static placeholder; `ReportPage` Print View renders raw `JSON.stringify(data, null, 2)`; `c881066` `listPartyCollectionSummary()` omits `totalCredit`/`collected` (`PartyCreditPage` is unmounted).
11. **Incomplete `verifySchemaSync` Gate on `c881066`**: `c881066` `src/lib/bootstrap.ts` checks only `weighbridge_tickets.ticket_type` instead of all 38 models / 382 scalar columns (Nov 13 ZIP / Nov 16 candidate).
12. **`Mbm-android-app` `ANDROID-ANON` Exposure (`R4-05`)**: Public `8bb150d1` leaks `ANON_KEY` and queries Supabase directly; private V4 archive is unpublished and untested (deferred to Phase 8 post-launch track).
13. **Google Drive `BusinessPrivate` Public Inheritance & GitHub Exposure (`R4-08`, `R4-09`)**: `BusinessPrivate` (`18uU1Y8A...`) returns HTTP `200` publicly; expired Nov 10 PAT requires audit/rotation; `MBM-Quarry-ERP` remains public pending the 4-stage `MBM-Quarry-ERP-updates` split.
14. **Pending Owner Policy & External Prerequisite Gates (`R4-01`–`R4-09`, `R5-01`–`R5-10`)**: 10 unresolved business/policy decisions (`F05` retention, `F08b` over-collection, `F06` edit date/refund/`DELETE`, `F11` 5% GST, `TONS`/`CFT` units, 7 seed materials & clean start, `F10` scope & `MBM_SYNC_*`, account provisioning, `T21` single-quarry launch, rollout priority & repo split) block final code changes.

---

## R4 Prerequisites & R5 Decisions Summary

- **R4 Inaccessible / Unverified External Sources (`R4-01`–`R4-09`)**: Live Supabase console/Data API toggle (`R4-01`), live HTTP Allowed/Denied matrix (`R4-02`), Vercel env vars (`R4-03`), Nov 16 11-file source + 4-file runner archives (`R4-04`), private Drive V4 Android archive (`R4-05`), lost Nov 10/Nov 16 artifacts requiring fresh QA regeneration (`R4-06`), physical quarry PC / spare Windows test VM / printer / Android keystore (`R4-07`), Nov 10 GitHub PAT rotation (`R4-08`), and immediate Drive `BusinessPrivate` lockdown (`R4-09`).
- **R5 Pending Owner Decisions (`R5-01`–`R5-10`)**: Ratified in Phase 1 (`P1.1`) before dependent code changes execute; features remain strictly fail-closed until signed off (`REMEDIATION_PLAN_2026_11.md` §4).

---

## Active Plan & Next Up

- **Authoritative Plan**: [[REMEDIATION_PLAN_2026_11]] (`docs/REMEDIATION_PLAN_2026_11.md`, Phases `0`–`8`, Gates `G-01`–`G-12`).
- **Latest Checkpoint**: [[CHECKPOINT_2026_11_28]] — full thought process, environment notes, and exact resume instructions.
- **Phase 0 Execution Progress (28 Nov 2026)**:
  | Step | Status | Notes |
  |------|--------|-------|
  | P0.1 — Drive lockdown | 🔴 OWNER ACTION NEEDED | Judah must remove public sharing on `BusinessPrivate` |
  | P0.2 — GitHub PAT | 🟡 OWNER ACTION NEEDED | Judah must revoke expired PAT, issue new one |
  | P0.3 — Archive workspace | ✅ DONE | Backup at `antigravity/brain/.../scratch/mbm-backup-2026-11-28/` |
  | P0.4 — Nov 16 archives | 🟡 OWNER QUESTION | Does Judah have the Nov 16 11-file ZIP? Fallback: Nov 13 4-file ZIP |
  | P0.5 — Branch reconciliation | ✅ DONE | `f79fde0` on `remediation/v2.5-release-prep`; tsc ✓; not pushed (needs PAT) |
- **Phase 1 Execution Progress**:
  | Step | Status | Notes |
  |------|--------|-------|
  | P1.1 — R5 sign-off | ✅ EFFECTIVELY DONE | All 10 R5 decisions recorded in DECISION_LOG and REMEDIATION_PLAN |
  | P1.2 — Supabase 503 | 🔴 OWNER ACTION NEEDED | Must re-enable Data API in Supabase Dashboard |
  | P1.3 — Verify mutations | 🔲 BLOCKED by P1.2 | |
  | P1.4 — Owner accounts | 🔴 OWNER ACTION NEEDED | Create VIJAI/AJAI Auth accounts + 3 `website_approver_principals` rows |
  | P1.5 — HTTP matrix | 🔲 BLOCKED by P1.2–P1.4 | |
- **Environment**: Git installed as MinGit portable at `C:\Users\User\AppData\Local\MinGit\cmd\git.exe` (NOT on PATH — prefix commands with `$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`). npm/npx blocked by PS ExecutionPolicy — use `cmd /c "npx ..."`.
- **Phases 2–8**: Unchanged — see [[REMEDIATION_PLAN_2026_11]].

> Historical pre-remediation notes (2026-08-28) are retained in `docs/CHANGELOG.md` and `docs/archive/`.
