---
type: architecture
title: MBM Quarry ERP — System Blueprint
moc: "[[HOME]]"
last_updated: "2026-11-28"
---

# MBM Quarry ERP — System Blueprint

> **Status (28 Nov 2026)**: Phases 0–4 verified locally on `remediation/v2.5-release-prep` (`aa47b5f`, migrations `001`–`009`). See [[AI_HANDOFF]] and [[REMEDIATION_PLAN_2026_11]] for live owner blockers (`P0.1`/`P0.2`/`P1.2`–`P1.5`) and remaining Phases 5–8.

## Runtime Stack & Ecosystem Topology

- **Desktop ERP Frontend & Local API**: Next.js 14 (App Router, RSC, Server Actions under `src/app/actions/`)
- **Primary Database**: SQLite via Prisma ORM (`prisma/local.db` in dev; `app.getPath("userData")/quarry.db` -> `%APPDATA%\MBM Quarry V2\quarry.db` in production)
- **Desktop Shell**: Electron (`desktop/main.js` per `package.json: "main": "desktop/main.js"`) wrapping Next.js standalone server + `electron-updater` (`releaseType: "draft"`)
- **Cloud Sync & Auth Backend**: Supabase (`MBM1` / `slgkzhchczgvfhryejqu` — currently **`503 PGRST002`** awaiting Dashboard Data API verification; hardened on 10 Nov 2026 via `9gz`–`9hr` to 36 RLS tables / 6 views / 5 RPCs)
- **Owner Dashboard (`MBM-Owner-Dashboard`)**: Separate Next.js web application on Vercel (`cee3e40` live with `WS-01`–`WS-04` defects; `repair/review-mbm-2026-11-10` @ `7038ab0` adds username login `JUDAH`/`VIJAI`/`AJAI`, 5 `security_barrier` `website_*` views, Q2 `/approvals`, and `/api/owner/*`, not yet deployed)
- **Android Mobile Client (`Mbm-android-app`)**: Public `main` @ `8bb150d1` (`ANDROID-ANON` hardcoded `ANON_KEY`, deferred); private Nov 10 V4 archive targets `/api/owner/session` & `/api/owner/dashboard` (`Phase 8`, post-launch)

---

## Source Layout & Folder Structure

* **`desktop/`**: Electron main/preload wrapper (`desktop/main.js`, `desktop/preload.js`). Launches the Next.js standalone server, manages window/splash lifecycle, `electron-updater` IPC, `VACUUM INTO` backups (`/api/database/backup-snapshot`), and Factory Reset recovery. *(Root `main.js` is legacy/unused by `package.json` and flagged for retirement/cleanup.)*
* **`prisma/`**: Prisma schema (`schema.prisma`), seed helpers (`seed.ts`), and local dev SQLite DB (`local.db` — excluded from git & `extraResources` on `c881066`/`86931b0+`).
* **`scripts/`**: Build, codegen, and verification tooling (`stamp-version.js`, `generate-sync-map.js`, `generate-bootstrap-ddl.js`, `generate-pg-schema.js`, `generate-supabase-sql.js`, `generate-release-manifest.js`, `validate-build.js`, `after-pack.js`, `test-phase1..7*.ts`).
* **`src/`**: Core Next.js 14 application codebase:
  * **`src/app/`**: App Router pages, layouts (`src/app/settings/layout.tsx`), API routes (`src/app/api/database/*`, retired `/api/test-sync`, `/api/test` awaiting `410` retirement), and Server Actions (`src/app/actions/` — `sales.ts`, `purchases.ts`, `expenses.ts`, `fuel.ts`, `credits.ts`, `employees.ts`, `weighbridge.ts`, `daybook_offline.ts`, `settings.ts`, `sync.ts`, `admin.ts`, `auth.ts`, `users.ts`). *(Note: `src/lib/offline-actions.ts` does not exist; server mutations live in `src/app/actions/`.)*
  * **`src/components/`**: React UI components (`src/components/modules/`, `src/components/ui/`, `src/components/app-shell.tsx`).
  * **`src/lib/`**: Core business logic, database access, identity, sync, and cloud bridges:
    * **`src/lib/migrations/`**: Versioned migration runner (`index.ts`, `runner.ts`, `definitions/001`–`009` on `remediation/v2.5-release-prep`). *(Replaces legacy `src/lib/migrations.ts` references.)*
    * **`src/lib/bootstrap.ts`**: Startup `initializeDatabase()`, full 38-model `verifySchemaSync()`, and clean-start materials (`defaultParties`/`Vehicles`/`Employees`/`Suppliers` emptied).
    * **`src/lib/prisma.ts`**: Singleton Prisma client & `ensureDatabase()` enforcing `PRAGMA journal_mode = WAL`, `busy_timeout = 5000` (`$queryRawUnsafe`), and `?connection_limit=1` (`P2.3`).
    * **`src/lib/domain/`**: Domain services (`inventory/`, `daybook/`, `ledger/`, `financial-events/`, `reports/`, `dashboard/`, plus `change-requests/decision-service.ts` on `c881066`).
    * **`src/lib/identity/`** *(on `c881066`)*: Scrypt `AppUser`/`AuthSession` auth (`service.ts`, `control.ts`).
    * **`src/lib/website/`** *(on `c881066`)*: Q2 approval transport & bridge (`provider-adapter.ts`, `decision-bridge.ts`, currently unwired until `P6.1`).
    * **`src/lib/sync/`**: Cloud sync engine (`sync-service.ts`, `sync-config.ts`, `outbox.ts`, `delivery-gate.ts`, `cutover-manifest.ts`, `staged-restore.ts`, `legacy-pending.ts`, `reconnect-delivery.ts`, `sync-lease.ts`).
    * **`src/lib/sales-engine.ts`**: Pricing, discount, and GST calculation engine (`F11` 5% GST gate).
* **`supabase/`**: PostgreSQL parity migrations (`supabase/migrations/`), `release-manifest.json`, and `schema-contract-deviations.json`.
* **`docs/`**: Master system documentation, [[REMEDIATION_PLAN_2026_11]], [[DATABASE_MAP]], [[BUSINESS_RULES]], [[ENGINEERING_RULES]], and ADRs.

---

## Ecosystem Data Flow & Cloud Security Boundary

```mermaid
graph TD
    subgraph Desktop["Desktop ERP (Electron + Next.js Standalone)"]
        UI["Client Components (src/components/)"] -->|sessionToken| SA["Server Actions (src/app/actions/)"]
        SA -->|auth & domain rules| DOM["Domain Services (src/lib/domain/)"]
        DOM -->|"$transaction"| DB["SQLite (%APPDATA%/MBM Quarry V2/quarry.db)"]
        DB -->|"F09: currently 'legacy' default (5 MIGRATED / 24 DEFERRED)"| SYNC["Sync Engine (sync-service.ts / outbox.ts)"]
        DB -->|PENDING ChangeRequest| BRIDGE["Q2 Bridge (decision-bridge.ts - unwired till P6.1)"]
    end

    subgraph Cloud["Supabase MBM1 (36 RLS Tables · 6 Views · 5 RPCs · Currently 503 PGRST002)"]
        SYNC -->|"JWT: mbm-desktop-sync@mbm.invalid (31-table allowlist)"| SUPA["Postgres Tables + apply_outbox_event (INVOKER)"]
        BRIDGE -->|"website_change_requests / claim & ack RPCs"| Q2["Q2 Approval Tables & website_decision_intents"]
        SUPA --> VIEWS["5 website_* security_barrier Views + website_approval_requests"]
    end

    subgraph Remote["Remote Owner Surfaces"]
        VIEWS --> DASH["MBM-Owner-Dashboard (Vercel: cee3e40 live -> 7038ab0+ target)"]
        Q2 <-->|"submit_change_request_decision (JUDAH/VIJAI/AJAI)"| DASH
        DASH -->|"/api/owner/session & /api/owner/dashboard"| AND["Mbm-android-app (8bb150d1 ANDROID-ANON deferred -> V4 Phase 8)"]
    end
```

### Active Delivery Mode & Cloud Boundary Notes (`F09`, `9gz`–`9hr`)
1. **Outbox vs Legacy Active Mode (`F09`)**: Although `cutover-manifest.ts` marks 5 models `MIGRATED` (`Party`, `Material`, `Employee`, `GlobalSettings`, `Vehicle`) and 24 `DEFERRED`, `delivery-gate.ts` holds an in-memory `{}` map with zero production callers to `setDeliveryMode()`. **All 29 models actively run in `"legacy"` mode**, keeping `sync_outbox_events` safely parked until `P6.3` verification.
2. **Cloud Boundary (`503 PGRST002` & `9gz`–`9hr`)**: Supabase `anon` has **zero** table/view/RPC grants across all 36 RLS-enabled tables. Desktop sync runs strictly as `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`), while Owner Dashboard reads only `security_barrier` `website_*` views as `JUDAH`/`VIJAI`/`AJAI`. Live REST calls remain blocked by `503 PGRST002` until `P1.2`.
3. **Mobile Client Boundary (`ANDROID-ANON`)**: Public `Mbm-android-app @ 8bb150d1` bypasses the Owner Dashboard and embeds `ANON_KEY` for direct `rest/v1/*` GETs (now blocked by `9gz` RLS + Data API OFF). Android is deferred to Stage 2 (`Phase 8`) to adopt the V4 `/api/owner/*` Bearer contract.

---

## Financial Event Invariants & Core Rules
- Facts (`FinancialEvent`) are intended to be **immutable** (`F04` requires converting direct `expenses.ts`/`fuel.ts` mutations to compensating events and adding `actor` attribution in `P3.5`).
- Ledger, Day Book, Reports, and Dashboard are **rebuildable projections** (using `business-date.ts` `Asia/Kolkata` keys and integer-paise arithmetic).
- Corrections never edit prior events — sale edits append `SALE_CORRECTED` (`supersedesEventId`) via `ChangeRequest` (`007`–`008`); approved `DELETE` voids await additive `009_*` implementation (`F06`, `R5-03`).
- Offline operation must always remain functional — SQLite is the primary source of truth (`D-001`).
- Restores must run via isolated staging databases (`.stage.db`) with pre-restore `.bak` backups (`staged-restore.ts`), and desktop backups use WAL-safe `VACUUM INTO` (`FULL66`).

---

## Related Docs
- [[REMEDIATION_PLAN_2026_11]] — comprehensive November 2026 remediation & release-readiness blueprint
- [[DATABASE_MAP]] — SQLite + Supabase schema, `001`–`008` migrations, and `9gz`–`9hr` cloud state
- [[FINANCIAL_EVENT_ARCHITECTURE]] — financial event system reference
- [[BUSINESS_RULES]] — quarry-specific business rules & confirmed accounting invariants
- [[DECISION_LOG]] & [[ADR-006-identity-approval-bridge-and-repo-split]] — architecture decisions
- [[DEPLOYMENT]] & [[AUTO_UPDATE]] — Windows NSIS packaging, DPAPI credentials, and `MBM-Quarry-ERP-updates` split

---

## 🚨 MANDATORY DATABASE CHANGE PROTOCOL (`GEMINI.md` Compliant)

This project uses a unified, versioned migration runner (`src/lib/migrations/index.ts` + `runner.ts`) and deterministic schema generation:
1. `prisma/schema.prisma` (Primary schema contract — **never** rename models/columns or reset DBs per `GEMINI.md`)
2. `src/lib/migrations/definitions/00N_*.ts` + `src/lib/migrations/index.ts` (`ALL_MIGRATIONS` — additive migrations only)
3. `supabase/migrations/` (PostgreSQL parity migrations & RPC functions, honoring `9gz`–`9hr` RLS)
4. `supabase/release-manifest.json` (SHA-256 release checksum manifest)

**Every additive DB change MUST follow this protocol:**
1. Update `prisma/schema.prisma` additively.
2. Append a new numbered migration in `src/lib/migrations/definitions/` and register it in `src/lib/migrations/index.ts` (`ALL_MIGRATIONS`).
3. Run `npm run prebuild` to regenerate `bootstrap-ddl.json`, `sync-map.json`, and `schema_pg.prisma` cleanly.
4. Run `npm run phase2:manifest` to update `supabase/release-manifest.json`.
5. Run verification (`npx prisma validate && npx tsc --noEmit && npm test && npm run phase1:verify && npm run phase2:verify`).
