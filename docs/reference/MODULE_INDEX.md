---
type: reference
title: Module Index
alias: ["Modules", "Code Map"]
tags:
  - architecture
  - modules
  - codebase
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# Module Index

This document maps module ownership, primary entry points, and branch-level availability across the MBM Quarry ERP codebase (`main` @ `72dbe5c` local vs `repair/review-mbm-2026-11-10` @ `c881066` vs unpublished Nov 16 candidate).

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[DATABASE_MAP]] · [[MAINTAINERS]] · [[ENGINEERING_RULES]] · [[VARIABLE_MAP]]

---

## Folder Ownership & Purpose

### 1. Desktop Shell (`desktop/`)
* **Purpose**: Hosts the Electron desktop wrapper, manages window lifecycle, SQLite pathing, IPC auto-updater, and database backup snapshots.
* **Entry Point**: `desktop/main.js` (per `package.json:86`; note root `main.js` is legacy/unused).
* **Key Files**:
  * `desktop/main.js`: Main Electron process control (`72dbe5c` uses `fs.copyFileSync` backup; `c881066` `FULL66` calls `/api/database/backup-snapshot` `VACUUM INTO`; still needs `local.db` removal from initial-boot/health-check/factory-reset, `'second-instance'` handler, and async child-process quiescence).
  * `desktop/preload.js`: Context bridge exposing safe IPC APIs to the renderer.

### 2. Database Layer (`prisma/`)
* **Purpose**: Defines SQLite and PostgreSQL schemas and seed entrypoints.
* **Entry Point**: `prisma/schema.prisma`
* **Key Files**:
  * `prisma/schema.prisma`: SQLite data model (`001`–`005` on `72dbe5c`; adds `AppUser`, `AuthSession`, `AppMeta`, `ChangeRequest` for `006`–`008` on `c881066`).
  * `prisma/schema_pg.prisma`: Generated PostgreSQL schema for Supabase (`npm run prebuild`).
  * `prisma/seed.ts`: Seed script for metadata/materials.
  * *Packaging Note*: `prisma/local.db` and `.env.production` were deleted from git in `86931b0` (`c881066`), and must be removed from `package.json:116-123` `extraResources` (`[[REMEDIATION_PLAN_2026_11]]` `P2.1`).

### 3. Application Core (`src/`)

#### A. Routing, API Routes & Server Actions (`src/app/`)
* **Entry Point**: `src/app/layout.tsx`
* **Module Pages & Settings (`src/app/`)**:
  * `/credit/list` (`src/app/credit/list/page.tsx`): Canonical unified ledger route mounting `<PartyLedgerPage />`.
  * `/fleet` (`src/app/fleet/page.tsx`): Renders `<FleetPage />` (currently a **static placeholder** across all snapshots).
  * `/settings/general`, `/settings/about`, `/settings/sync`, `/settings/user-logs`, `/settings/tally`.
* **API Routes (`src/app/api/`)**:
  * `database/export/route.ts`, `database/import/route.ts`: DB export/import (control-gated on `c881066`).
  * `database/backup-snapshot/route.ts` *(added `c881066` `FULL66`)*: `VACUUM INTO` snapshot endpoint gated by `x-mbm-backup-token`.
  * `test/route.ts`: Unauthenticated `GET` calling `listVehicles()` + leaking `e.stack` (pending `410` retirement in `P2.5`).
  * `test-sync/route.ts`: Active on `72dbe5c`; **retired (`410`)** on `c881066`.
* **Server Actions (`src/app/actions/`)**:
  * `sales.ts`: Sales CRUD, `getLastBookPage` / `checkDuplicateSaleBookNumber` (protected book/slip flow), outbox emission (`purgeNonGstSales` retired on `c881066`).
  * `purchases.ts`: Supplier boulder purchase logs and outbox emission (`upsertPartyByName`/`upsertVehicleByNumber` inside `runTx` on `c881066`).
  * `expenses.ts`: Operational expenses & Day Book bindings (`requireActor` + `verifyEditPassword` on `c881066`).
  * `fuel.ts`: Fuel purchases, vehicle stats & Day Book bindings (`requireActor` + `verifyEditPassword` on `c881066`).
  * `credits.ts`: Party collections, supplier payments, employee/other credits (`listPartyCollectionSummary()` lacks `totalCredit`/`collected` on `72dbe5c` & `c881066`; fixed via `party-summary.ts` in Nov 16 candidate).
  * `weighbridge.ts`: Weighbridge ticketing (`72dbe5c`/`c881066` have clamping & concurrency gaps; Nov 16 candidate adds auth, negative-net refusal, conditional `FIRST_WEIGHT` update, and unbounded FIFO queue).
  * `employees.ts`: Worker records and chronological `getEmployeeLedger` (`ISS-06` fixed on `c881066`).
  * `daybook_offline.ts`: Offline Day Book summary & opening-balance mutations.
  * `auth.ts`: Legacy PIN verification (`verifyEditPassword`) and in-memory attempt counters.
  * `settings.ts`, `admin.ts`, `sync.ts`, `database.ts`, `audit-logs.ts`, `dashboard.ts`, `materials.ts`, `parties.ts`, `vehicles.ts`, `setup-supabase.ts`, `tally.ts`.
  * `change-requests.ts` *(added `c881066`)*: Submit/list/apply/reject `ChangeRequest` edits and deletes.
  * `users.ts` *(added `c881066`)*: Desktop `AppUser` worker management (currently lacks production First-Run enrollment UI/action).

#### B. UI Components (`src/components/`)
* **Reusable UI & Shell**: `src/components/ui/`, `src/components/app-shell.tsx` (reconnect sync poll & status badge)
* **Change Requests UI** *(added `c881066`)*: `src/components/change-requests-panel.tsx`
* **Module Views & Forms (`src/components/modules/`)**:
  * `sales-entry-form.tsx` & `sales-page.tsx`
  * `boulder-purchases-page.tsx` *(replaces inaccurate `boulder-purchase-form.tsx`)*
  * `expense-entry-form.tsx` & `expenses-page.tsx` *(replaces inaccurate `expense-form.tsx`)*
  * `weighbridge-forms.tsx` *(under `src/app/weighbridge/weighbridge-forms.tsx` on `c881066` / Nov 16)*
  * `party-ledger-page.tsx` (`ISS-02` fixed via `party-selection.ts` on `c881066`)
  * `credit-pages.tsx`: Houses `PartyCollectionPage`, `EmployeeCreditPage`, `OtherCreditPage`, and **unmounted legacy `PartyCreditPage`** (superseded by `/credit/list` -> `PartyLedgerPage`).
  * `report-page.tsx`: Daily Closing & Party Statement views (**Print View currently renders raw `<pre>{JSON.stringify(data)}</pre>`**, pending `P3.2` fix).
  * `fleet-page.tsx`: **Static placeholder** (`activeTab` CSS toggle only, 0 forms/actions, pending `P3.4` implementation).
  * `dashboard.tsx`, `day-book-page.tsx`, `employee-ledger-page.tsx`, `employees-page.tsx`, `fuel-management-page.tsx`, `inventory-page.tsx`, `master-data-page.tsx`, `material-rates-page.tsx`, `user-logs-viewer.tsx`, `vehicle-expenses-page.tsx`.

#### C. Business, Identity, Website & Sync Logic (`src/lib/`)
* **Database & Migration Pipeline**:
  * `src/lib/migrations/index.ts` & `src/lib/migrations/runner.ts` *(replaces inaccurate `src/lib/migrations.ts`)*: Deterministic versioned SQLite DDL migrations (`001`–`005` on `72dbe5c`; `001`–`008` on `c881066` adding `006_worker_identity.ts`, `007_change_requests.ts`, `008_change_request_fingerprint.ts`).
  * `src/lib/bootstrap.ts`: Schema verification & initialization (`72dbe5c` hardcodes private seed arrays and checks only `ticket_type`; `c881066` empties private arrays; Nov 13 ZIP / Nov 16 upgrades `verifySchemaSync` to all 38 models / 382 scalar columns).
  * `src/lib/prisma.ts`: Prisma Client factory and SQLite lifecycle (pending `PRAGMA journal_mode = WAL`, `busy_timeout = 5000`, `?connection_limit=1`).
* **Identity & Authorization (`src/lib/identity/`, *added `c881066`*)**:
  * `service.ts`: Scrypt-hashed `AppUser`, `AuthSession`, `requireActor`, `worker_enrollment_completed`.
  * `control.ts`: Owner-authorized `CONTROL_PRINCIPAL_KEY` & `requireControlActor`.
* **Website Approval Bridge (`src/lib/website/`, *added `c881066`, currently unwired*)**:
  * `provider-adapter.ts` & `decision-bridge.ts`: Outbound `website_change_requests` / inbound `website_claim_decision` & `website_acknowledge_decision` contracts (not yet wired into `auto-sync.ts` / `client-sync.ts`).
* **Domain Services (`src/lib/domain/`)**:
  * `change-requests/` *(added `c881066`)*: `decision-service.ts` (applies approved edits with `SALE_CORRECTED` & `recordFingerprint`; approved `DELETE` currently refuses apply).
  * `daybook/`: `service.ts`, `projector.ts`, `types.ts`, plus **`c881066` additions**: `business-date.ts` (UTC-midnight Day Book keys + local-day bounds), `payment-summary.ts` (`paymentCashBook`), `cash-movements.ts`, `expense-payments.ts`.
  * `ledger/`: `party-ledger-service.ts`, `projector.ts`, `service.ts`, plus **Nov 16 unpublished candidate**: `party-summary.ts` (single-CTE party credit/collection/outstanding SQL).
  * `reports/service.ts`: `getReportData()` (8-way `Promise.all` snapshot tear pending `P3.2` single-transaction fix).
  * `audit/service.ts`, `auth/roles.ts`, `credit/service.ts`, `dashboard/service.ts`, `financial-events/*`, `inventory/service.ts`, `trips/service.ts`.
* **Sync & Restore Engine (`src/lib/sync/`)**:
  * `outbox.ts` *(hardware device registration + atomic outbox queue/delivery; there is no `device-identity.ts`)*
  * `sync-lease.ts` *(replaces inaccurate `lease.ts`)*: Sync lease mutual exclusion (`withSyncLease`).
  * `delivery-gate.ts` & `cutover-manifest.ts`: 29-model cutover (`5` `MIGRATED` / `24` `DEFERRED`; `_deliveryModes = {}` defaults all 29 models to `"legacy"`).
  * `sync-config.ts`, `sync-service.ts`, `auto-sync.ts`, `connectivity.ts`, `diff-service.ts`, `shadow-reconciliation.ts`, `staged-restore.ts`, `restore-files.ts`, `restore-state.ts`, `sync-diagnostics.ts`, `sync-health.ts`.
  * **`c881066` sync additions**: `legacy-pending.ts` (`ISS-09`), `reconnect-delivery.ts` (`ISS-09`), `credential-hygiene.ts` (`F-3` PIN stripping).
* **Supabase Clients (`src/lib/supabase/`)**:
  * `client-sync.ts`: Technical sync account client (`mbm-desktop-sync@mbm.invalid` via `MBM_SYNC_*` on `c881066`).
  * `client.ts`, `server.ts`.
* **Shared Utilities & Pricing**:
  * `src/lib/party-selection.ts` *(added `c881066` for `ISS-02`)*
  * `src/lib/sales-engine.ts`: CFT pricing, discounts, and hardcoded 5% CGST/SGST (`F11`).
  * `src/lib/validators/schemas.ts`, `src/lib/utils/{action-response,print,sanitize-error,serialize}.ts`.
