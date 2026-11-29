---
type: handoff
title: AI Session Handoff
tags:
  - handoff
  - status
last_updated: "2026-11-29"
---

# AI Session Handoff — MBM Quarry ERP

> [!IMPORTANT]
> Read [[DECISION_LOG|DECISION_LOG.md]], [[DATABASE_MAP|DATABASE_MAP.md]], [[REMEDIATION_PLAN_2026_11|REMEDIATION_PLAN_2026_11.md]], and [[CHECKPOINT_2026_11_29|CHECKPOINT_2026_11_29.md]] before modifying schema, sync, or release logic. Never reset databases, rename columns/models, or commit secrets/DBs/private vehicle lists (`GEMINI.md`).

---

## 1. Current State Summary

- **Repo & Branch**: `E:\project\MBM1` on `main` + `remediation/v2.5-release-prep` (version `2.5.0`, transition release `v2.5.0` dual-published per P7.2 Stage 2).
- **Live Cloud (`MBM1`, `slgkzhchczgvfhryejqu`)**: Deny-default RLS (`36/36` tables), `001`–`009` + Phase 2/3/5 + `20261129000000_website_views_exclude_voided.sql` applied; QA test data scrubbed and pre-QA baseline restored (`1` sale `₹3,990`, `6` boulders, `0` expenses, `ROCK` stock `562`).
- **Live Owner Dashboard (`https://mbm-owner-dashboard.vercel.app`)**: Deployed on Production at `8dd039b` (`main` synced at `27393ab` with `repair/review-mbm-2026-11-10`); verified `/` (`Cloud reachable`), `/sales?date=2026-07-04` (`₹3,990.00`), `/boulder?date=2026-08-14` (`222.0` qty), `/approvals` Q2 write-back, `/api/owner/session` + `/api/owner/dashboard`, and `/customer/*` closed.
- **Updates Pipeline & Installer (`v2.5.0`)**: `.github/workflows/release.yml` fixes hyphenated asset names (`MBM-Quarry-V2-Setup-2.5.0.exe`, `.blockmap`, `latest.yml`) for `judahwilson-v/MBM-Quarry-ERP-updates` + legacy transition `judahwilson-v/MBM-Quarry-ERP`.

---

## 2. Phase Execution Board

| Phase | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **P0** | Private data lockdown, credential hygiene, repo boundary prep | **DONE** | `scripts/validate-build.js`, CI secret/artifact checks |
| **P1** | Clean-room SQLite migrations (`001`–`009`), Prisma `busy_timeout`, bootstrap | **DONE** | `tests/inventory/bootstrap.test.ts`, `migration-001-to-009.test.ts` |
| **P2** | Supabase deny-default RLS, technical sync principal, DPAPI setup tokens | **DONE** | `npm run phase2:verify`, live `MBM1` REST verification (`200`/`403`) |
| **P3** | `R5` integer-paise financial logic, `R5-03` void reversals, site lock | **DONE** | `r5-phase3-policies.test.ts`, `party-summary.test.ts`, `p36-p37-gates.test.ts` |
| **P4–P5** | Durable outbox delivery, reconnect convergence, `MBM-Owner-Dashboard` read contract & Q2 RPC bridge | **DONE** | `npm run phase4:verify`, `npm run phase5:verify`, `provider.test.ts`, live `8dd039b` `/api/owner/*` + UI date-bound checks |
| **P6.1** | Desktop ↔ website `ChangeRequest` bridge + sync integration | **DONE** | `npm run phase6:verify`, `p61-sync-integration.test.ts` |
| **P6.2** | Live Desktop ↔ `MBM1` ↔ Owner Dashboard E2E QA (5 scenarios + negatives + cleanup) | **DONE** | Clean DB `p62_e2e.ts` (`stage1`..`stage3_neg`), live Vercel UI (`6fe53e4a`, `b8aa51f6`), SQL cleanup & REST check |
| **P7.1** | Installer build hygiene + clean spare Windows PC runtime QA | **PARTIAL** | Local build & unpack hygiene **PASSED** (`190,168,881` bytes, `0` leaks); **remaining**: spare Windows PC install/runtime QA |
| **P7.2** | Public `MBM-Quarry-ERP-updates` repo & draft workflow Stages 1–2 | **DONE** | `app-update.yml` points to `judahwilson-v/MBM-Quarry-ERP-updates` (`releaseType: draft`), `UPDATES_REPO_TOKEN` configured |
| **P7.3** | Proof auto-update `v2.5.1` -> flip `MBM-Quarry-ERP` private (Stages 3–4) | **PENDING** | Blocked until P7.1 clean spare PC install + dual-publish release verification |
| **P7.4** | Palakkad clean-start DB cleanup, 99-vehicle import, counter commissioning | **PENDING** | Blocked until P7.1/P7.3 + `R5-04` accountant GST sign-off |

---

## 3. Open Items & Immediate Next Steps

1. **Execute P7.1 / P7.3 / P7.4 Physical Hardware & Business Sign-Offs**:
   - Install `v2.5.0` (`MBM-Quarry-V2-Setup-2.5.0.exe` or auto-update from `v2.4.8`) on a spare Windows PC for P7.1 runtime QA (first-run `/setup`, DPAPI storage, offline->online sync, backup/restore, `app-update.yml -> MBM-Quarry-ERP-updates`).
   - Run **P7.3 Stages 3–4**: remove legacy dual-attach block from `.github/workflows/release.yml`, ship proof `v2.5.1` purely from `MBM-Quarry-ERP-updates`, confirm spare PC auto-updates from `v2.5.0 -> v2.5.1`, then flip `MBM-Quarry-ERP` private.
   - Obtain accountant GST sign-off (`R5-04`), clean `MBM1` dummy seed data with verified backup, import `99` unique vehicles, enroll Palakkad workstation (`palakkad-main`), and rotate temporary PATs/QA passwords.

> **Environment Reminders**: MinGit portable at `C:\Users\User\AppData\Local\MinGit\cmd` (`$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`). PowerShell ExecutionPolicy blocks `npm.ps1` — use `cmd /c "npm ..."`. Local stray `prisma/local.db*` and `.env*` inside `.next/standalone` must remain absent (`scripts/validate-build.js`).