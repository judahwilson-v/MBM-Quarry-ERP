---
type: handoff
title: Session Checkpoint (2026-11-29)
tags:
  - handoff
  - checkpoint
last_updated: "2026-11-29"
---

# Session Checkpoint — 2026-11-29 (P6.2 Live E2E Complete + v2.4.8 Installer Rebuilt)

> **Resume Rule**: Read [[AI_HANDOFF|AI_HANDOFF.md]] first, run `git status --short`, preserve all additive migrations (`001`–`009`), and never reset databases or rename columns.

---

## 1. Repository & Remote State

| Surface | Branch / Identifier | Status |
| :--- | :--- | :--- |
| **Desktop Repo** | `E:\project\MBM1` (`remediation/v2.5-release-prep`, `ae05a7d` CI green) | Committed, pushed, GitHub Actions CI passed (`46180478338`, `46180471858`) |
| **Owner Dashboard Repo** | `E:\project\mbm-dashboard` (`repair/review-mbm-2026-11-10`, `8dd039b`) | P1 `dayBounds`/void-label fix committed, pushed, and promoted to Vercel Production |
| **Live Supabase Project** | `MBM1` (`slgkzhchczgvfhryejqu`, `https://slgkzhchczgvfhryejqu.supabase.co`) | Baseline restored cleanly post-QA; `website_outgoing_sales` excludes `voided_at IS NOT NULL` |
| **Live Owner Dashboard** | `https://mbm-owner-dashboard.vercel.app` (`8dd039b`) | Live Production (`AY2eyhYNMn6uwWUmAG3iBMEFUWTc`); verified UI date filters, `/approvals`, `/api/owner/*`, and sign-out |
| **Public Updates Repo** | `https://github.com/judahwilson-v/MBM-Quarry-ERP-updates` | P7.2 Stages 1–2 configured (`app-update.yml` targets this repo, `releaseType: draft`) |

---

## 2. Live Credentials / IDs Used (Operational Mapping Only — Secrets Redacted)

- **Technical Sync Principal**: `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) — verified REST password-grant login (`200 OK`), `global_settings` safe upsert (`200`), `global_settings.admin_pin` select blocked (`403`), and `website_approver_principals` read (`200`, active owners: `JUDAH`, `VIJAI`, `AJAI`).
- **Owner UIDs**:
  - `JUDAH`: `be314394-5b09-430a-b1cb-27293348d852` (`principal_id = 'JUDAH'`)
  - `VIJAI`: `5eeee6b2-81f6-47c8-9bfa-8e3c011c94ea` (`principal_id = 'VIJAI'`, `vijai@mbm.com`)
  - `AJAI`: `d64f3905-96de-4b31-b7f4-b5562262351f` (`principal_id = 'AJAI'`)
- **Quarry Site Lock**: `global_settings(id = 'default').quarry_site_id = 'palakkad-main'`.

---

## 3. Code & Schema Fixes Completed for P6.2

1. **Canonical Owner `principalId` in Bootstrap** (`src/app/actions/users.ts`, `src/app/setup/page.tsx`, `tests/inventory/dpapi-bootstrap.test.ts`):
   - Derived canonical owner `principalId` (`JUDAH` / `VIJAI` / `AJAI`) and persisted it into both un-enrolled `AppUser.id` and `AppMeta["website_approver_user:<uid>"].id` so `websiteProviderTransport.issuerActive()` matches Supabase `website_approver_principals.principal_id`.
2. **DMMF Scalar Column Filtering & Partial Snapshot Resolution** (`src/lib/sync/sync-service.ts`, `tests/website-bridge/p61-sync-integration.test.ts`):
   - Added `MODEL_SCALAR_META` (`Prisma.dmmf`), `filterScalarColumns()`, `isCompleteScalarSnapshot()`, and `resolveUpsertEntityPayload()` in push/retry/`DIRECT_PUSH_MODELS` loops so partial or synthetic-annotated `AuditLog.after` objects push valid table columns.
3. **`inventory_stock` `material_name` Collision Merge** (`src/lib/sync/sync-service.ts`):
   - Handled Postgres `23505` / `inventory_stock_material_name_key` during `DIRECT_PUSH_MODELS` push by summing local delta into the remote stock record, updating remote quantity/timestamp, and atomically re-keying local `InventoryTransaction.stockId` and `InventoryStock.id`.
   - Added matching `P2002` merge resolution for `inventory_stock` in `pullSync()`.
4. **Cloud View Void Exclusion** (`supabase/migrations/20261129000000_website_views_exclude_voided.sql`, `supabase/release-manifest.json`, live Supabase `MBM1`):
   - Applied `CREATE OR REPLACE VIEW public.website_outgoing_sales WITH (security_barrier = true, security_invoker = false)` adding `AND voided_at IS NULL`.

---

## 4. P6.2 Live E2E Verification Results (Against Clean Production-Bootstrapped SQLite + Live `MBM1` + Live Vercel UI)

| Scenario | Verified Behavior |
| :--- | :--- |
| **1. Clean Bootstrap & Offline Writes** | Bootstrapped clean SQLite (`39` tables, migrations `001`–`009`); offline pre-enrollment `requireActor` failed closed; recorded offline `saveSale` (`₹500`), `saveIncomingBoulder` (`ROCK`, `₹500`), `saveExpense` (`₹100`), `savePartyCollection` (`₹100`), `saveCashTransfer` (`₹50`); `pendingCount: 39`. |
| **2. Fault Recovery & Reconnect Pull/Push** | Injected transient network failure on `outgoing_sales` (`status: PARTIAL_SUCCESS`, `pushed: 32`, `pulled: 503`); re-poll converged cleanly to `status: IDLE`, `pendingCount: 0`, `lastError: null`, including merging `ROCK` (`cmx0rvdg6...` -> `cmr03hk9w...`, `qty=567`). Verified cloud `website_*` parity (`Sale=500`, `Boulder=500`, `Expense=100`). |
| **3. Website `edit_fields` Approval Roundtrip** | `EMP1` submitted `qty: 10 -> 12` (`editRequestId=cmx0rwgc8...`); `VIJAI` approved on `/approvals` (`https://mbm-owner-dashboard.vercel.app`) with note `Approved P62 E2E qty edit`; desktop `pollWebsiteApprovals()` applied `qty=12, finalAmount=600, remainingCredit=400`; `triggerSync()` pushed `status: IDLE`; Owner Dashboard `/sales` updated to `Qty: 12.0, ₹600.00`, `Sales less recorded expenses` updated `₹400.00 -> ₹500.00`. |
| **4. Approved `DELETE` -> `R5-03` Void Parity** | `EMP1` submitted delete request (`deleteRequestId=cmx0s0xce...`); `VIJAI` approved on `/approvals`; `pollWebsiteApprovals()` marked `voidedAt`, emitted `SALE_VOIDED`, reversed sale; `triggerSync()` pushed void (`status: IDLE`); `website_outgoing_sales` returned `0` rows for the voided ID; Desktop Today's Sales returned to `0`, Dashboard `Last recorded cash` returned `₹250.00 -> ₹50.00`, `Sales less recorded expenses` returned to `-₹100.00`, and `/sales` excluded the voided sale. |
| **5. Negative & Boundary Checks** | Drifted `recordFingerprint` failed closed with `CONFLICT` (`qty` remained `10`); local `JUDAH` self-approval refused; live Supabase RPC `submit_change_request_decision` self-approval (`VIJAI` on `VIJAI` request) refused `400 P0001 ("Self approval is not allowed")`; `R5-02` over-collection tracked `customerAdvance: 500` (`totalCredit: 1500, collected: 2000, outstanding: 0`). |
| **Cleanup & Baseline Restoration** | Targeted SQL transaction + REST verification confirmed `MBM1` restored to pre-QA baseline: `sales_cnt=1` (`₹3,990`), `boulder_cnt=6`, `expenses_cnt=0`, `change_reqs_cnt=0`, `intents_cnt=0`, `rock_qty=562`, `qa_mats_left=0`, `qa_parties_left=0`. |

---

## 5. Owner Dashboard P1 Fix & Live Vercel Production Verification (`8dd039b` — COMPLETED)

1. **UTC ISO Query Bounds for Postgres `TIMESTAMP WITHOUT TIME ZONE` (`E:\project\mbm-dashboard\src\lib\erp-read-contract.ts`)**:
   - Converted `dayBounds(date)` and `monthStart` in `loadOwnerOverview` to emit canonical UTC ISO instants via `new Date(...).toISOString()` (`2026-11-08T18:30:00.000Z`..`2026-11-09T18:30:00.000Z`), matching Desktop `parseBusinessDate()` timestamps so Postgres never drops `+05:30` and excludes same-day IST-midnight sales/boulders.
2. **`/approvals` Void Label & Readable Diff (`E:\project\mbm-dashboard\src\lib\approvals\format.ts`)**:
   - Mapped both `'delete'` and `'delete_sale'` to `'Sale removal request'` and formatted JSON delete snapshots (`Quantity: ... · Amount: ₹... · Credit: ₹... → Void / Remove`) to avoid horizontal overflow.
3. **Tests, Build & Live Production Deployment**:
   - Ran `npx tsc --noEmit`, `npx eslint src` (`0` errors; pre-existing lint errors exist only in `tests/`), `npm run test:contract` (`26` cohesive checks passed), `npm run test:approvals` (`16` tests passed), `tests/owner-login` Vitest (`19` tests passed), and `npm run build` (`Next.js 16.3.0`).
   - Pushed `8dd039b` on `repair/review-mbm-2026-11-10` and promoted it to Vercel Production (`AY2eyhYNMn6uwWUmAG3iBMEFUWTc`).
   - Verified live on `https://mbm-owner-dashboard.vercel.app`: `/sales?date=2026-07-04` returns `1 record loaded` (`Dummy Party 1`, `₹3,990.00`), `/boulder?date=2026-08-14` returns `1 record loaded` (`ROCK`, `222.00`, `₹5,772.00`), `GET /` unauthenticated -> `307 /login`, `POST /api/owner/session` (`200`), `GET /api/owner/dashboard` (`200` / `401` on invalid or missing token), and `DELETE /api/owner/session` (`200 {"signedOut":true}`).

---

## 6. Post-Edit Verification & Installer Audit (2026-11-29)

- `npx tsc --noEmit` — **PASSED**
- `npm run lint` — **PASSED** (0 errors, 2 pre-existing `react-hooks/exhaustive-deps` warnings)
- `npm test` — **PASSED** (15 Vitest unit files / 75 tests, unified fixture suites 4 files / 46 tests, plus `ledger-replay`, `sync-config`, `system-info`, `dashboard-metrics`, `sale-edit-proposal`)
- `npx prisma validate` — **PASSED**
- `npm run phase2:verify && npm run phase4:verify && npm run phase5:verify && npm run phase6:verify && npm run phase7:verify` — **ALL PASSED**
- `npm run electron:build-win` — **PASSED**:
  - `release-v2\MBM Quarry V2 Setup 2.4.8.exe`: `190,168,881` bytes (`sha512: CyLQm88uhFRcowCtwpJUbq5hwlkboHb32lvdG0BrqByWa5/AVNeACLa+MU0uDxQWrAbWoZV6AjVa6hLypE7B5A==`)
  - `release-v2\MBM Quarry V2 Setup 2.4.8.exe.blockmap`: `198,934` bytes
  - `release-v2\latest.yml`: `355` bytes (`version: 2.4.8`)
  - `release-v2\win-unpacked\resources\app-update.yml`: `owner: judahwilson-v`, `repo: MBM-Quarry-ERP-updates`, `releaseType: draft`
  - `query_engine-windows.dll.node`: `21,182,976` bytes
  - Forbidden `.env*` / `*.db*` / `sync-credentials.enc` inside unpacked resources: **0**

---

## 7. Remaining User / Physical Hardware Actions Before Full Production Cutover

1. **Sync `MBM-Owner-Dashboard` `main` Branch (optional housekeeping)**: Merge `repair/review-mbm-2026-11-10` (`8dd039b`) into `MBM-Owner-Dashboard` `main` (Vercel Production already serves `8dd039b`).
2. **P7.1 Clean Spare Windows PC / VM Runtime QA**: Install `MBM Quarry V2 Setup 2.4.8.exe` on a spare Windows machine, verify first-run `/setup` DPAPI enrollment, `MBM-desktop-sync`, print preview, backup/restore, and update check.
3. **P7.3 Stages 3–4 (After P7.1/P7.2)**: Publish proof `v2.5.1` to `MBM-Quarry-ERP-updates`, confirm spare PC `electron-updater` upgrades cleanly, then flip `MBM-Quarry-ERP` private.
4. **P7.4 Palakkad Clean-Start & Cutover**: Accountant GST approval (`R5-04`), clean dummy pre-launch data in `MBM1` with pre-backup, import 99 unique vehicles (`BusinessPrivate`), enroll Palakkad PC (`palakkad-main`).
5. **Rotate Temporary GitHub PAT / QA Passwords** used during remediation before handover.
