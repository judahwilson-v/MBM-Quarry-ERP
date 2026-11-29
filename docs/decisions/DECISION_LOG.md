---
type: decisions
title: Architecture Decision Log
alias: ["ADR Index", "Decisions"]
tags:
  - adr
  - decisions
  - architecture
moc: "[[HOME]]"
last_updated: "2026-11-29"
---

# MBM Quarry ERP — Architecture Decisions

> [!NOTE]
> Detailed decision records are available in modular ADR files:
> - [[ADR-001-offline-first|ADR-001: Offline-First Architecture]]
> - [[ADR-002-sync-model|ADR-002: Sync Model Architecture]]
> - [[ADR-003-financial-events|ADR-003: Financial Events Source of Truth]]
> - [[ADR-004-desktop-packaging|ADR-004: Desktop Packaging and Deployment]]
> - [[ADR-005-domain-rules|ADR-005: Domain Rules and Constraints]]
> - [[ADR-006-identity-approval-bridge-and-repo-split|ADR-006: Identity, Approval Bridge & Repo Privacy Split]]

This file records every long-lived or irreversible project decision.
- **Business Rules** → see [[BUSINESS_RULES]]
- **Remediation Execution Plan** → see [[REMEDIATION_PLAN_2026_11]]
- **Decisions here** → explain *why* the project is locked to a specific implementation choice.

---

## D-001: Offline-First SQLite
SQLite is the primary operational database. Supabase is secondary (sync target only).
**Reason**: The quarry must operate reliably without internet. Cloud outages must never block daily work.

## D-002: Financial Events as Source of Truth
All monetary actions create immutable `FinancialEvent` records. Ledger, Day Book, Reports, and Dashboard are projections rebuilt from events.
**Reason**: Prevents silent data drift across modules. Enables audit replay and disaster recovery. *(Note `F04` / `P3.5`: `expenses.ts` and `fuel.ts` still require remediation to emit compensating events instead of direct updates.)*

## D-003: Rebuildable Projections
Ledger and Day Book are disposable projections. If corrupted, they are rebuilt from financial events.
**Reason**: Makes recovery deterministic. Projections are never the source of truth.

## D-004: Payment Field Decomposition
Payments are stored as explicit `cashPaid`, `bankPaid`, `gPayPaid` fields — not a single enum.
**Reason**: Mixed payments (part cash, part GPay) are a standard quarry workflow.

## D-005: Electron for Desktop Packaging
The quarry app is delivered as an Electron desktop application wrapping a Next.js standalone server.
**Reason**: Quarry office staff need a native desktop experience. Browser-only deployment is unsuitable.

## D-006: Data–Code Separation in Production
App code lives in `Program Files` (Windows) / `.app` (macOS). User data lives in `app.getPath("userData")/quarry.db` (`%APPDATA%\MBM Quarry V2\quarry.db` on Windows).
**Reason**: Application upgrades must never overwrite business data.

## D-007: Legacy Field Preservation During Migration
Old text-based fields (e.g., `vehicleNumber`, `partyName`) are preserved while normalized FK columns are added alongside.
**Reason**: Existing records must remain readable. Migration happens one workflow at a time. *(Aligned with `GEMINI.md` additive-only rules.)*

## D-008: Business Logic Layering
Business rules are isolated in domain service functions. UI components call the service — they never embed business rules.
**Reason**: Testability, maintainability, and ability to reuse logic across future surfaces (mobile, web dashboard).

## D-009: Phase Discipline
A phase is frozen (build passes, docs updated) before the next phase begins. Speculative features go to [[IDEAS]], not `ROADMAP.md`.
**Reason**: Prevents uncontrolled feature creep during AI-assisted development.

## D-010: Edit Password `1177` *(Superseded — Nov 2026)*
> **Status (Nov 2026)**: **Superseded** by [[#D-017: Desktop Worker (`EMP1`/`EMP2`) & Owner (`JUDAH`/`VIJAI`/`AJAI`) Identity Split]], [[#D-018: Approval Split (New Sales Exempt; Edits/Deletes via `ChangeRequest`)]], and [[ADR-006-identity-approval-bridge-and-repo-split]].

Originally, sales edit and delete protection used hardcoded password `1177`, later replaced by `global_settings.admin_pin` (`"8888"`) / `delete_pin` (`"7711"`). On `repair/review-mbm-2026-11-10` (`c881066`), per-user scrypt-hashed `AppUser`/`AuthSession` (`006_worker_identity`) and `ChangeRequest` owner approval (`007_change_requests`) supersede static shared counter passwords (`1177` is retired; legacy `"8888"`/`"7711"` paths are targeted for full retirement in `P3.5`).

## D-011: Auto-Updater Active *(Revised — 4-Stage `MBM-Quarry-ERP-updates` Repo Split Planned)*
> **Status (Nov 2026)**: Core `electron-updater` + `"releaseType": "draft"` + `latest.yml` mechanism is **preserved (`do-not-touch`)** per [[#D-019: Preserved Do-Not-Touch Entry & Updater Behaviors]]. Publish target is planned to move from `MBM-Quarry-ERP` to public `MBM-Quarry-ERP-updates` per [[#D-023: 4-Stage `MBM-Quarry-ERP-updates` Repository Privacy Split]].

`electron-updater` infrastructure is configured and active via GitHub Releases (`releaseType: "draft"`, `autoDownload = false`, pre-update `VACUUM INTO` backup) to ensure quarry workstations receive updates seamlessly.

## D-012: Owner Dashboard Separation *(Evolved — `7038ab0` Q2 Approval Write-Back & Mobile API)*
> **Status (Nov 2026)**: Live Vercel still serves `cee3e40` (`WS-01`–`WS-04` defects). Review branch `repair/review-mbm-2026-11-10` (`7038ab0`) evolves the Owner Dashboard from a pure read-only email-login portal into a **username-authenticated owner portal & mobile API host** with controlled Q2 approval write-back.

The Owner Dashboard remains a **separate Next.js web application** (`MBM-Owner-Dashboard`) connecting to Supabase and must never be merged into the Electron ERP. On `7038ab0`, it reads 5 `security_barrier` `website_*` views, closes `/customer/*`, authenticates `JUDAH`/`VIJAI`/`AJAI` via `MBM_OWNER_LOGIN_BINDINGS`, handles `/approvals` write-back via `submit_change_request_decision`, and exposes `/api/owner/session` + `/api/owner/dashboard` for future mobile clients.

## D-013: Backup Strategy
The Backup Manager (in `/settings/about` and pre-update hooks) creates snapshot backups in the user/backup folder. On `c881066` (`FULL66`), `desktop/main.js` uses WAL-safe SQLite `VACUUM INTO` via `/api/database/backup-snapshot` (`x-mbm-backup-token`) instead of raw `fs.copyFileSync`. Export creates a portable `.db` file; Import/Restore stages via `.stage.db` and swaps atomically after explicit confirmation (`staged-restore.ts`).
**Reason**: Protects against accidental data loss and WAL corruption at the quarry.

## D-014: Consolidated Settings Hierarchy
Diagnostics, backup, sync tools, user logs, and export settings are structurally united under `/settings/*` using a tabbed navigation layout (`src/app/settings/layout.tsx`).
**Reason**: Reduces sidebar clutter, establishes a unified administrative context, and improves operator navigation without breaking Next.js App Router boundaries.

## D-015: RAID Mode Constraints *(Retired — `F03`, Nov 2026)*
> **Status (Nov 2026)**: **Permanently Retired (`F03`)**. On `repair/review-mbm-2026-11-10` (`c881066`), `purgeNonGstSales` (`src/app/actions/sales.ts`) returns `{ success: false, error: "Bulk purge of sales has been retired..." }` and deletes zero rows.

Bulk non-GST sales purging (`RAID Mode`) is permanently retired from the ERP to prevent unrecoverable accounting and tax history destruction.

## D-016: Explicit Multi-Body Vehicle Capacity
Vehicles optionally persist both `companyBodyQty` and `extraBodyQty`. Forms allow explicit selection of either.
**Reason**: Accounts for realistic physical modifications (side boards) on trucks, eliminating invalid quantity deviation warnings when trucks carry known, standard larger loads.

---

## November 2026 Ecosystem Decisions (`D-017` – `D-025`)

## D-017: Desktop Worker (`EMP1`/`EMP2`) & Owner (`JUDAH`/`VIJAI`/`AJAI`) Identity Split
Desktop ERP uses shared-workstation scrypt-hashed `AppUser` accounts `EMP1` (normal operator) and `EMP2` (absence cover) with **no email requirement**; Owners (`JUDAH`, `VIJAI`, `AJAI`) authenticate to the Website/Mobile surface via Supabase Auth + `MBM_OWNER_LOGIN_BINDINGS` + `website_approver_principals` and **do not require daily desktop logins or desktop SSO**.
**Reason**: Matches actual Palakkad quarry staffing (offline counter operators vs remote owners) without blocking offline work on cloud Auth. *(See [[ADR-006-identity-approval-bridge-and-repo-split]].)*

## D-018: Approval Split (New Sales Exempt; Edits/Deletes via `ChangeRequest`)
Operators create **new sales without owner approval**. Editing or deleting an existing sale requires submitting a queued `ChangeRequest` (`007_change_requests`, `008_change_request_fingerprint`), reviewed by owners on `/approvals` and applied deterministically on the desktop (`decision-service.ts`).
**Reason**: Preserves fast counter throughput while establishing an immutable, tamper-checked (`recordFingerprint`) approval trail for post-entry changes (`9bx`, `F06`). *(Scope for non-sale edits/deletes remains gated by `R5-07`.)*

## D-019: Preserved Do-Not-Touch Entry & Updater Behaviors
Two confirmed production workflows are locked against breaking changes across all remediation phases:
1. **Book/Slip Entry Flow** (`src/app/actions/sales.ts:119-171`, `src/components/modules/sales-entry-form.tsx`): Automatic `bookNumber`/`pageNumber` increment (`1..100` rollover) across `outgoingSale` and `incomingBoulder`, allowing manual non-sequential overrides with soft duplicate confirmation.
2. **Auto-Updater & Draft-First Pipeline** (`desktop/main.js`, `updater-overlay.tsx`, `package.json`, `.github/workflows/release.yml`): `electron-updater` with `autoDownload = false`, `releaseType: "draft"`, pre-update backup, `.blockmap` upload, `latest.yml` assertion, and `--draft=false` finalization.
**Reason**: Explicitly mandated by quarry owner operational continuity and release safety requirements (`R3`).

## D-020: Zero Secrets, Bundled DBs, or Private Vehicle Lists in Public Code / Installers
Private quarry vehicle directories (`99` unique vehicles in `BusinessPrivate`), party/employee/supplier seed arrays (`bootstrap.ts`), `.env.production`, and `prisma/local.db` MUST NEVER be committed to git, shipped in `extraResources`, or exposed in public Drive folders (`BusinessPrivate` lockdown `P0.1`). Runtime `MBM_SYNC_*` credentials on Windows are stored via DPAPI (`safeStorage` -> `sync-credentials.enc`, `P2.6`).
**Reason**: Eliminates credential leakage and customer/fleet data exposure (`R4-09`, `F10`).

## D-021: Fail-Closed Policy Discipline & November 2026 R5 Ratification Status
No code may invent or guess unresolved business rules without explicit owner sign-off (`REMEDIATION_PLAN_2026_11` §4 `R5-01`–`R5-10`). As of **28 November 2026**, all 10 `R5` owner decisions are ratified (with **`R5-04` pending accountant approval**):

### Confirmed Owner Decisions
- **Financial Record Retention & Weekly Archival (`R5-01`, `F05` — CONFIRMED)**:
  - Weekly archival/cleanup removes older ordinary sales from the main active sales screen without permanently deleting financial records.
  - Keep ordinary sales accessible in an archive for up to **3 months**.
  - After 3 months, an owner may manually authorize permanent deletion of eligible ordinary sales details after an explicit confirmation listing affected records. **No automatic destructive purge.**
  - Strictly preserve customer credit ledgers, payments, outstanding balances, advances, reversals, vehicle master records/numbers, and audit logs independently of sales deletion; unpaid credit-linked sales must retain necessary references until settled.
- **Over-Collection / Customer Advances (`R5-02`, `F08b` — Option B, CONFIRMED)**: Allow overpayments as **explicit customer advances** (e.g., `₹5,000` outstanding, `₹6,000` paid -> `₹0` outstanding and `₹1,000` customer advance). **Never** represent a customer advance as ordinary negative outstanding credit.
- **Sale Corrections, Refunds & Deletions (`R5-03`, `F06` — CONFIRMED)**:
  - `3a` (Option A): Correct the original sale on its **original date** and recalculate the affected Day Book.
  - `3b` (Option B): Automatically record a **customer refund** or **customer advance** when an edited sale amount becomes lower than the amount already collected, explicitly distinguishing **money actually refunded** (outflow) from **money retained as customer advance**.
  - `3c` (Option A): Mark an approved sale deletion as **`VOID`** and record an accounting reversal while preserving the original transaction and full audit history (additive-only per `GEMINI.md`).
- **Units (`R5-05` — CONFIRMED)**: Keep measurement units strictly separate (`CFT` for current boulder purchases & aggregate sales; no auto `TONS`-to-`CFT` conversion). Future weighbridge mode will record `TONS` separately without estimating/converting between units.
- **Palakkad Setup & Clean Start (`R5-06` — CONFIRMED)**: Keep the 7 editable default materials (`6a` Option A), perform a one-time authenticated CSV import for the `99` unique vehicles (`6b` Option A, never in git/installers, deduped), and execute a pre-backed-up, audited cleanup of dummy transactional rows preserving schemas and migration history (`6c`).
- **Employee Permissions, Approval Scope & `MBM_SYNC_*` (`R5-07` — CONFIRMED)**: Keep `EMP1`/`EMP2` routine work and same-day corrections fast; require owner approval for sale deletes/voids, closed/previous-day corrections, high-value/backdated financial changes (owner-configurable threshold, no hardcoded rupee amount), opening cash/bank edits, sensitive settings, backup restores, and future weighbridge ticket voids. Store `MBM_SYNC_*` via Windows DPAPI only.
- **User Accounts (`R5-08` — CONFIRMED)**: `EMP1` (normal operator), `EMP2` (backup operator), `JUDAH` / `VIJAI` / `AJAI` (all 3 Owner-level access), credentials delivered outside GitHub/source/ordinary chat.
- **Single-Quarry Scope (`R5-09`, `T21` — Option A, CONFIRMED)** and **Rollout / Repo Privacy Split (`R5-10` — CONFIRMED)**: Stage 1 Desktop + Supabase + Owner Dashboard (Palakkad only), Stage 2 Android; 4-stage `MBM-Quarry-ERP-updates` split verified on spare Windows PC/VM before flipping `MBM-Quarry-ERP` private, plus privacy review of Owner Dashboard/Android repos and token rotation.

### Pending Accountant Approval
- **Tax / GST (`R5-04`, `F11` — Option A, ACCOUNTANT APPROVAL PENDING)**: Retain the simple `5%` intra-state calculation (`2.5%` CGST + `2.5%` SGST). **Accountant confirmation is still required before production use**; do not represent the GST configuration as legally verified without it.

**Reason**: Aligns system behavior with ratified Palakkad quarry operations while preventing silent financial corruption, premature destructive deletion, and unverified tax claims.

## D-022: Supabase Deny-Default RLS (`9gz`–`9hr`) & Technical Sync Principal
Supabase `MBM1` operates under deny-default RLS (`36/36` tables enabled, `0` `anon` privileges, `ALTER DEFAULT PRIVILEGES` revoked). Desktop sync authenticates exclusively as ordinary technical user `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) restricted to a 31-table allowlist (excluding `roles`, `sync_state`, `global_settings.admin_pin`/`delete_pin`) and `SECURITY INVOKER` outbox RPCs (`apply_outbox_event`, `apply_party_outbox_event`). Owner web/mobile reads use `security_barrier` `website_*` views.
**Reason**: Eliminates `anon` full-database exposure and limits blast radius if a desktop credential is compromised.

## D-023: 4-Stage `MBM-Quarry-ERP-updates` Repository Privacy Split
Because `MBM-Quarry-ERP` is public and contains historical `local.db`/PIN commits in git history, the desktop release target will split cleanly in 4 stages (`P7.2`–`P7.3`): (1) create public artifact-only `MBM-Quarry-ERP-updates`; (2) dual-publish transition release `v2.5.0` pointing `app-update.yml` to `MBM-Quarry-ERP-updates`; (3) verify proof auto-update `v2.5.1` from `MBM-Quarry-ERP-updates` only; (4) flip `MBM-Quarry-ERP` private.
**Reason**: Protects proprietary source code and git history while preserving zero-touch `electron-updater` upgrades for installed Windows workstations (`github_exposure_plan.txt`).

## D-024: Two-Stage Ecosystem Rollout Priority (Desktop + Owner Dashboard First; Android Deferred)
**Stage 1** delivers the hardened Desktop ERP (`v2.5.1+`), live Supabase `MBM1`, and `MBM-Owner-Dashboard` (`7038ab0+`). **Stage 2 (`Phase 8`)** defers `Mbm-android-app` until the private Nov 10 V4 native auth source is published, `ANDROID-ANON` (`8bb150d1`) is completely eliminated, and physical device QA passes against `/api/owner/*`.
**Reason**: Owners already have secure mobile/desktop web access via `MBM-Owner-Dashboard` (`7038ab0+`), avoiding launch risk from the insecure `8bb150d1` Android client (`R5-10`).

## D-025: Multi-Quarry (`T21`) Deferred for Palakkad Single-Quarry Launch
Launch (`v2.5`) is scoped strictly to the **Palakkad single quarry** (`quarry_site_id = "palakkad-main"` handshake guard in `P3.7`), deferring full multi-tenant `quarry_id` partitioning across all 36 tables and RPCs to a dedicated additive migration post-launch (`GEMINI.md` compliant, `R5-09`).
**Reason**: Avoids high-risk 36-table/RPC schema rewrites before Palakkad go-live while preventing accidental second-site `"default"` singleton collisions.

## D-026: Phase 2–4 Hardening Contracts (Migration `009`, DPAPI, Site Lock, Build Hygiene, Unified Test Harness)
1. **Additive Migration `009` & Postgres Parity (`GEMINI.md` compliant)**: Added `outgoing_sales` (`voided_at`, `void_reason`, `void_change_request_id`, `archived_at`), `party_collections` (`advance_amount`, `refund_amount`), `financial_events` / `audit_logs` (`actor_user_id`, `actor_name`), and `global_settings` (`high_value_approval_threshold`, `quarry_site_id`) via `009_sale_void_and_actor_audit.ts` and `supabase/migrations/20261128000000_phase3_void_actor_site_lock.sql`, updating explicit `9hg` column-allowlist `SELECT` grants without exposing PINs.
2. **Integer-Paise Financial Correctness (`src/lib/domain/money.ts`) & `R5` Policies**: Replaced floating-point arithmetic in `party-summary.ts`, `reports/service.ts`, `party-ledger-service.ts`, `sales-engine.ts`, `daybook/service.ts`, and `daybook-actions.ts`; corrected setup-compatibility `saveSale(id)` edits (`sales.ts`) to emit superseding `SALE_CREATED` events and recalculate Day Book cleanly; excluded `VOID` sales consistently across reports, dashboards, ledgers, and Day Book while implementing `R5-01` weekly archival + 3-month previewed deletion, `R5-02` explicit `customerAdvance`, and `R5-03` `3b`/`3c` `REFUND`/`ADVANCE` and `VOID` reversals.
3. **Fail-Closed Sync Site Lock (`verifyQuarrySiteLock`) & `syncState.upsert`**: `pushSync()` and `pullSync()` validate local `AppMeta["quarry_site_id"]` (falling back to `GlobalSettings.quarrySiteId`) against remote `global_settings(id="default").quarry_site_id` BEFORE creating/updating sync cursors or mutating rows; catch handlers upsert `syncState` (`default` / `pull_state`) so early handshake refusals never trigger `P2025`.
4. **Prisma `6.19.3` SQLite `PRAGMA busy_timeout` & Build/Standalone Hygiene**: Switched `PRAGMA busy_timeout = 5000;` in `src/lib/prisma.ts:59` from `$executeRawUnsafe` to `$queryRawUnsafe` (SQLite returns a row for `busy_timeout`), wrapped `npm run build` in `scripts/build-app.js` using an isolated temp prerender DB (`DATABASE_URL` in `os.tmpdir()`), stripped `.env*`/`*.db*`/`sync-credentials.enc` from `.next/standalone` in `scripts/copy-prisma-engine.js`, and enforced `.next/standalone` + `release-v2` secret scanning in `scripts/validate-build.js` + `.github/workflows/ci.yml`.
5. **Cross-Platform Test Suite & CI Unification**: Made all 8 `tests/*/runner.mjs` runners and `network-deny.cjs` Windows-compatible, added `tests/inventory/migration-001-to-009.test.ts` (real v8 -> v9 upgrade without data loss), and wired `scripts/run-test-suites.mjs` into `npm test` and `npm run verify:all`.
**Reason**: Eliminates production SQLite driver crashes, `.next/standalone/.env` secret leakage in installers, multi-site sync mixups, and silent CI blind spots while upholding `GEMINI.md` data-preservation guarantees.

## D-027: P6.2 Live Cloud/Desktop E2E Contract Fixes
1. **Canonical Owner `principalId` in First-Run Bootstrap (`src/app/actions/users.ts`, `src/app/setup/page.tsx`)**: Mapped enrolled owner identities (`JUDAH`, `VIJAI`, `AJAI`) via canonical uppercase `principalId` in both `AppUser.id` (for un-enrolled DBs) and `AppMeta["website_approver_user:<uid>"]` instead of random CUIDs, aligning desktop approval polling with `website_approver_principals.principal_id`. Added optional PIN support on `BootstrapOwnerAccount` for additional website-linked owners.
2. **DMMF Scalar Column Filtering & Partial Snapshot Resolution (`src/lib/sync/sync-service.ts`)**: Added `MODEL_SCALAR_META`, `filterScalarColumns()`, `isCompleteScalarSnapshot()`, and `resolveUpsertEntityPayload()` across `pushSync()` so partial or synthetic-annotated `AuditLog.after` payloads (`edit_fields`, `edit_remarks`, `void` with synthetic `status: "VOID"`, `{ remarks }`) resolve cleanly against current SQLite scalar columns without PostgREST schema errors.
3. **`inventory_stock` `material_name` Collision Merge (`src/lib/sync/sync-service.ts`)**: Added deterministic `23505` / `inventory_stock_material_name_key` merge resolution in `pushSync()` (`DIRECT_PUSH_MODELS`, remapping local `stock_id` to canonical remote ID and merging quantities losslessly without double-counting) and `P2002` resolution in `pullSync()` (re-keying local `InventoryTransaction.stockId` and `InventoryStock.id` atomically to the canonical remote ID).
4. **`website_outgoing_sales` Void Exclusion (`supabase/migrations/20261129000000_website_views_exclude_voided.sql`)**: Updated `public.website_outgoing_sales` (`security_barrier=true, security_invoker=false`) to filter `AND voided_at IS NULL`, keeping `R5-03` compensating voids excluded from Owner Dashboard totals and lists without destructive deletion.
**Reason**: Discovered and verified during live P6.2 E2E testing against Supabase `MBM1` and `https://mbm-owner-dashboard.vercel.app`.
