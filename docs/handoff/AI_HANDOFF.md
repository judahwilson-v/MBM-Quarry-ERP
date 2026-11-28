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

- **Repo & Branch**: `E:\project\MBM1` on `remediation/v2.5-release-prep` (version `2.4.8`, build stamp `v2.4.8 at 2026-11-29 00:42`).
- **Live Cloud (`MBM1`, `slgkzhchczgvfhryejqu`)**: Deny-default RLS (`36/36` tables), `001`–`009` + Phase 2/3/5 + `20261129000000_website_views_exclude_voided.sql` applied; QA test data scrubbed and pre-QA baseline restored (`1` sale `₹3,990`, `6` boulders, `0` expenses, `ROCK` stock `562`).
- **Live Owner Dashboard (`https://mbm-owner-dashboard.vercel.app`)**: Operational with Q2 approval write-back (`VIJAI` verified end-to-end). See **Blocked / Open Items** for P1 `dayBounds` UTC-ISO Overview bug discovered during P6.2 UI QA.
- **Rebuilt Installer (`release-v2/`)**: `MBM Quarry V2 Setup 2.4.8.exe` (`190,168,881` bytes, `app-update.yml -> judahwilson-v/MBM-Quarry-ERP-updates`, `0` leaked `.env*`/`*.db*`/`sync-credentials.enc`).

---

## 2. Phase Execution Board

| Phase | Scope | Status | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **P0** | Private data lockdown, credential hygiene, repo boundary prep | **DONE** | `scripts/validate-build.js`, CI secret/artifact checks |
| **P1** | Clean-room SQLite migrations (`001`–`009`), Prisma `busy_timeout`, bootstrap | **DONE** | `tests/inventory/bootstrap.test.ts`, `migration-001-to-009.test.ts` |
| **P2** | Supabase deny-default RLS, technical sync principal, DPAPI setup tokens | **DONE** | `npm run phase2:verify`, live `MBM1` REST verification (`200`/`403`) |
| **P3** | `R5` integer-paise financial logic, `R5-03` void reversals, site lock | **DONE** | `r5-phase3-policies.test.ts`, `party-summary.test.ts`, `p36-p37-gates.test.ts` |
| **P4–P5** | Durable outbox delivery, reconnect convergence, `MBM-Owner-Dashboard` read contract & Q2 RPC bridge | **DONE** | `npm run phase4:verify`, `npm run phase5:verify`, `provider.test.ts` |
| **P6.1** | Desktop ↔ website `ChangeRequest` bridge + sync integration | **DONE** | `npm run phase6:verify`, `p61-sync-integration.test.ts` |
| **P6.2** | Live Desktop ↔ `MBM1` ↔ Owner Dashboard E2E QA (5 scenarios + negatives + cleanup) | **DONE** | Clean DB `p62_e2e.ts` (`stage1`..`stage3_neg`), live Vercel UI (`6fe53e4a`), SQL cleanup & REST check |
| **P7.1** | Installer build hygiene + clean spare Windows PC runtime QA | **PARTIAL** | Local build & unpack hygiene **PASSED** (`190,168,881` bytes, `0` leaks); **remaining**: spare Windows PC install/runtime QA |
| **P7.2** | Public `MBM-Quarry-ERP-updates` repo & draft workflow Stages 1–2 | **DONE** | `app-update.yml` points to `judahwilson-v/MBM-Quarry-ERP-updates` (`releaseType: draft`), `UPDATES_REPO_TOKEN` configured |
| **P7.3** | Proof auto-update `v2.5.1` -> flip `MBM-Quarry-ERP` private (Stages 3–4) | **PENDING** | Blocked until P7.1 clean spare PC install + dual-publish release verification |
| **P7.4** | Palakkad clean-start DB cleanup, 99-vehicle import, counter commissioning | **PENDING** | Blocked until P7.1/P7.3 + `R5-04` accountant GST sign-off |

---

## 3. Open Items & Immediate Next Steps

1. **Fix Owner Dashboard `Today's Sales` P1 Bug (`E:\project\mbm-dashboard`)**:
   - In `src/lib/erp-read-contract.ts`, `dayBounds()` and `monthStart` emit `+05:30` strings (`2026-11-29T00:00:00+05:30`), which Postgres `TIMESTAMP WITHOUT TIME ZONE` evaluates without offset (`2026-11-29 00:00:00`), hiding same-day IST-midnight sales (`2026-11-28T18:30:00`) from Overview `Today's Sales` and `/sales?date=` filters.
   - Update `dayBounds`/`monthStart` to emit `.toISOString()` UTC bounds, update `format.ts:3` for `'delete'` label (`Sale removal request`), run dashboard contract/approval tests + build, push `repair/review-mbm-2026-11-10`, and manually redeploy on Vercel (auto-deploy on push is disabled in `vercel.json`).
2. **Execute P7.1 / P7.3 / P7.4 Physical Hardware & Business Sign-Offs**:
   - Install `release-v2\MBM Quarry V2 Setup 2.4.8.exe` on a spare Windows PC for P7.1 runtime QA (first-run `/setup`, DPAPI storage, offline->online sync, backup/restore, auto-updater check).
   - Run P7.2/P7.3 release flow (`v2.5.0` transition -> `v2.5.1` auto-update check -> make `MBM-Quarry-ERP` private).
   - Obtain accountant GST sign-off (`R5-04`), clean `MBM1` dummy seed data with verified backup, import `99` unique vehicles, enroll Palakkad workstation (`palakkad-main`), and rotate temporary PATs/QA passwords.

> **Environment Reminders**: MinGit portable at `C:\Users\User\AppData\Local\MinGit\cmd` (`$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`). PowerShell ExecutionPolicy blocks `npm.ps1` — use `cmd /c "npm ..."`. Local stray `prisma/local.db*` and `.env*` inside `.next/standalone` must remain absent (`scripts/validate-build.js`).