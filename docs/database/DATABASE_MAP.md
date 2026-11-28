---
type: reference
title: Database Map
alias: ["DB Map", "Schema"]
tags:
  - database
  - sqlite
  - supabase
  - prisma
  - sync
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# DATABASE MAP

## Architecture
The application uses **SQLite** for local, offline-first data storage and **Prisma** (`prisma/schema.prisma`) as the ORM. **Supabase** (`MBM1`, project `slgkzhchczgvfhryejqu`) acts as the secondary cloud sync and Owner Dashboard backend.

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-001-offline-first]] · [[ADR-002-sync-model]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[VARIABLE_MAP]] · [[glossary]] · [[BUSINESS_RULES]] · [[MODULE_INDEX]]

---

## Critical Rules ("Never Change") — `GEMINI.md`
1. **Never reset databases or delete migrations.**
2. **Never recreate schemas.**
3. **Never rename Prisma models or database columns.**
4. **Never modify IDs or change relations.** *(Unless explicitly instructed and approved by the user).*
5. **Always preserve existing user data.** *(Any "clean start" for Palakkad dummy/QA rows must use audited transactional cleanup after backups, never `prisma migrate reset` or deleting migrations).*
6. **Prefer additive migrations.** Backward compatibility across existing desktop SQLite databases and Supabase Postgres is mandatory.

---

## SQLite Pathing (Production vs Dev)
* **Development**: `prisma/local.db` (or `DATABASE_URL` in local `.env` — historically `prisma/dev.db` in early docs).
* **Production (Electron)**: `app.getPath("userData")/quarry.db` -> `C:\Users\<User>\AppData\Roaming\MBM Quarry V2\quarry.db` (Electron `productName: "MBM Quarry V2"`, package name `mbm-quarry-erp`).
* **Bundled `local.db` & `.env.production` Removal (Packaging Remediation)**:
  * **Historical Behavior (`72dbe5c`)**: `package.json` `extraResources` bundled `prisma/local.db` (containing real/test data) and `.env.production` (containing sync credentials), and `desktop/main.js` copied `standalone/prisma/local.db` on initial boot, Factory Reset, and Startup Health Check.
  * **Verified November 2026 State (`c881066` / `86931b0` Packaging Break)**: Commit `86931b0` deleted `prisma/local.db` and `.env.production` from git, **but** `package.json:116-123` still lists both in `extraResources` (breaking `scripts/validate-build.js` and packaging) and `desktop/main.js:249-261, 402-427, 501-505` (`c881066`) still copies/checks `standalone/prisma/local.db`.
  * **Required Target (`REMEDIATION_PLAN_2026_11` Steps `P2.1`–`P2.2`, `P2.6`)**: Never bundle `local.db` or `.env.production`. Clean installs must create a fresh `quarry.db` in `app.getPath("userData")` via `initializeDatabase(prisma)` (`001`–`008`+ migrations + clean-start materials), store `MBM_SYNC_*` credentials at runtime via Windows DPAPI (`safeStorage` -> `sync-credentials.enc`), and back up via `VACUUM INTO` (`FULL66`, with atomic `quarry.db`/`-wal`/`-shm` fallback during Factory Reset if `nextProcess` is down).

---

## Migration & Sync Strategy

### 1. Versioned Migration Runner (`src/lib/migrations/index.ts` & `src/lib/migrations/runner.ts`)
*(Supersedes legacy single-file references to `src/lib/migrations.ts`.)*
On desktop startup, `ensureDatabase()` (`src/lib/prisma.ts`) invokes `initializeDatabase()` -> `runMigrations()`, executing deterministic SQLite migrations tracked in `schema_migrations`:

| Version | Migration ID | Snapshot Availability | Purpose |
|:--------|:-------------|:----------------------|:--------|
| `1` | `001_baseline` | `main` (`72dbe5c`) & `c881066` | Baseline 32 model tables + indexes |
| `2` | `002_repair_weighbridge_columns` | `main` & `c881066` | Repair `weighbridge_tickets` `ticketType` -> `ticket_type` |
| `3` | `003_ensure_legacy_columns` | `main` & `c881066` | Backfill additive columns from legacy `ensureSQLiteColumn` / `migrate.js` |
| `4` | `004_backfill_timestamps` | `main` & `c881066` | Set `NULL` `updated_at` to `CURRENT_TIMESTAMP` |
| `5` | `005_outbox_foundation` | `main` & `c881066` | Add `device_identity` and `sync_outbox_events` |
| `6` | `006_worker_identity` | `repair/review-mbm-2026-11-10` (`c881066`) | Add `app_users`, `auth_sessions`, `app_meta` (scrypt worker/control identity) |
| `7` | `007_change_requests` | `repair/review-mbm-2026-11-10` (`c881066`) | Add `change_requests` (owner approval workflow for sale edits/deletes) |
| `8` | `008_change_request_fingerprint` | `repair/review-mbm-2026-11-10` (`c881066`) | Add `record_fingerprint` to `change_requests` for tamper/conflict detection |
| `9` *(planned)* | `009_sale_void_and_actor_audit` | Planned (`P3.5` / `P3.7`) | Additive `voided_at` / `void_reason` / `void_change_request_id` (`F06`), `actor_user_id` / `actor_name` (`F04`), persistent lockout, `GlobalSettings.quarry_site_id` (`T21`) |

- **Schema Count**: Local `main` (`72dbe5c`) defines **34** Prisma models (+ `schema_migrations` = 35 SQLite tables). Repair branch `c881066` defines **38** Prisma models (`34` + `AppUser`, `AuthSession`, `AppMeta`, `ChangeRequest`) across **382** scalar columns.
- **Startup Gate (`src/lib/bootstrap.ts`)**: Local `72dbe5c` and `c881066` `verifySchemaSync()` check only `weighbridge_tickets.ticket_type`; the Nov 13 ZIP / Nov 16 candidate upgrades `verifySchemaSync()` to inspect all **38 models / 382 scalar columns** via `PRAGMA table_info`.
- **SQLite Concurrency (`ISS-10`)**: `c881066` `runner.ts` adds `retryDatabaseBusy()` + pinned `$transaction(..., { maxWait: 10000, timeout: 20000 })`, **but** `src/lib/prisma.ts` still lacks `PRAGMA journal_mode = WAL` (`$queryRawUnsafe`), `PRAGMA busy_timeout = 5000`, and `?connection_limit=1` (planned in `P2.3`).

### 2. Sync Engine, Outbox Cutover (`F09`) & Staged Restore
- **Active Delivery Posture (`F09`)**: `src/lib/sync/cutover-manifest.ts` classifies **5** models as `MIGRATED` (`Party`, `Material`, `Employee`, `GlobalSettings`, `Vehicle`) and **24** models as `DEFERRED`. However, `src/lib/sync/delivery-gate.ts` stores `_deliveryModes = {}` in memory only with zero production callers to `setDeliveryMode()`, so **all 29 sync-config models currently default fail-closed to `"legacy"`**.
- **Idempotent Cloud Ingestion (`apply_outbox_event`)**: Uses `sync_event_inbox` on Supabase Postgres (`20260827190147_phase4_party_outbox_pilot.sql`, `20260828031041_phase5_generic_outbox_dispatch.sql`, hardened to `SECURITY INVOKER` in `9hk`).
- **Safe Staged Restore (`src/lib/sync/staged-restore.ts`)**: Downloads into `.stage.db`, verifies FK integrity and row counts, writes a `.bak` backup, and performs an atomic 3-way swap with journal recovery (`restore-files.ts`).
- **Money Type Discipline (`F12`)**: All existing monetary columns in `prisma/schema.prisma` are `Float` (`REAL` in SQLite, `double precision` in Postgres) and **MUST NOT be renamed or destructively altered** per `GEMINI.md`. Financial math in domain services must use integer-paise arithmetic (`Math.round(val * 100)`).
- **Multi-Quarry Scope (`T21`)**: Zero `quarry_id` / `tenant_id` columns exist in SQLite or Supabase; singleton rows (`sync_state`, `global_settings`, `device_identity`) use `id = "default"`. Deferred for Palakkad single-quarry launch (`R5-09` Option A adds `quarry_site_id` handshake lock).

---

## SQLite Schema Reference (All 38 Prisma Models + `schema_migrations`)

All database tables follow `snake_case`, mapped from `PascalCase` Prisma models in `prisma/schema.prisma` (`main`) and migrations `006`–`008` (`c881066`).

### 1. Core Operational & Master Tables (Baseline `001`–`004`)

#### `vehicles` (`Vehicle`)
- `id` (String, PK, `cuid()`)
- `vehicle_number` (String, Unique)
- `party_id` (String, Nullable FK -> `parties.id`, `ON DELETE SET NULL`)
- `party_name` (String, Nullable)
- `company_body_qty` (Float, Nullable)
- `extra_body_qty` (Float, Nullable)
- `vehicle_type` (String, Nullable)
- `trip_count` (Int, Default `0`)
- `engine_hours` (Float, Nullable)
- `created_at` (DateTime, Default `now()`)
- `updated_at` (DateTime, Auto-updated)

#### `parties` (`Party`)
- `id` (String, PK, `cuid()`)
- `party_name` (String, Unique)
- `phone` (String, Nullable)
- `address` (String, Nullable)
- `party_group` (String, Nullable)
- `created_at` (DateTime)
- `updated_at` (DateTime)

#### `materials` (`Material`)
- `id` (String, PK, `cuid()`)
- `material_name` (String, Unique)
- `rate_per_cft` (Float, Default `0`)
- `created_at` (DateTime)
- `updated_at` (DateTime)

#### `suppliers` (`Supplier`)
- `id` (String, PK, `cuid()`)
- `supplier_name` (String, Unique)
- `phone` (String, Nullable)
- `address` (String, Nullable)
- `created_at` (DateTime)
- `updated_at` (DateTime)

#### `employees` (`Employee`)
- `id` (String, PK, `cuid()`)
- `name` (String, Unique)
- `phone` (String, Nullable)
- `address` (String, Nullable)
- `role` (String, Default `"STAFF"`)
- `balance` (Float, Default `0`) — positive = quarry owes worker; negative = worker owes advance
- `created_at` (DateTime)
- `updated_at` (DateTime)

#### `employee_ledgers` (`EmployeeLedger`)
- `id` (String, PK, `cuid()`)
- `employee_id` (String, FK -> `employees.id`, `ON DELETE CASCADE`)
- `date` (DateTime)
- `type` (String) — `'SALARY'`, `'ADVANCE'`, `'PAYMENT'`, `'DEDUCTION'`
- `amount` (Float)
- `balance` (Float) — insertion-time snapshot (`getEmployeeLedger` on `c881066` derives chronological balances dynamically for `ISS-06`)
- `description` (String, Nullable)
- `created_at` (DateTime)

#### `outgoing_sales` (`OutgoingSale`)
- `id` (String, PK, `cuid()`)
- `sale_date` (DateTime)
- `serial_number` (Int, Unique Nullable)
- `book_number` (Int, Nullable)
- `page_number` (Int, Nullable)
- `vehicle_id` (String, Nullable FK -> `vehicles.id`, `ON DELETE SET NULL`)
- `party_id` (String, Nullable FK -> `parties.id`, `ON DELETE SET NULL`)
- `material_id` (String, Nullable FK -> `materials.id`, `ON DELETE SET NULL`)
- `vehicle_number` (String), `party_name` (String), `material_name` (String)
- `rate_per_cft` (Float), `qty` (Float), `original_qty` (Float, Nullable), `quantity_reason` (String, Nullable), `trip_delta` (Int, Default `1`)
- `discount_type` (String, Default `"fixed"`), `discount_value` (Float, Default `0`), `amount` (Float)
- `gst_enabled` (Boolean, Default `false`), `gst_rate` (Float, Default `5`), `sgst` (Float, Default `0`), `cgst` (Float, Default `0`), `gst_amount` (Float, Default `0`), `final_amount` (Float)
- `cash_paid` (Float, Default `0`), `bank_paid` (Float, Default `0`), `gpay_paid` (Float, Default `0`), `paid_total` (Float, Default `0`), `remaining_credit` (Float, Default `0`)
- `remarks` (String, Nullable), `created_at` (DateTime), `updated_at` (DateTime)

#### `incoming_boulder` (`IncomingBoulder`)
- `id` (String, PK, `cuid()`)
- `date` (DateTime)
- `book_number` (Int, Nullable)
- `page_number` (Int, Nullable)
- `vehicle_id` (String, Nullable FK), `party_id` (String, Nullable FK), `material_id` (String, Nullable FK)
- `vehicle_number` (String), `party_name` (String), `material_name` (String, Default `"ROCK"`)
- `qty` (Float), `remarks` (String, Nullable), `time` (String, Nullable)
- `rock_rate` (Float, Default `26`), `amount` (Float, Default `0`)
- `cash_paid` (Float, Default `0`), `bank_paid` (Float, Default `0`), `gpay_paid` (Float, Default `0`), `paid_total` (Float, Default `0`), `remaining_credit` (Float, Default `0`)
- `settled` (Boolean, Default `false`), `vehicle_rent` (Float, Default `0`), `combined_payment` (Boolean, Default `false`)
- `created_at` (DateTime), `updated_at` (DateTime)

#### `financial_events` (`FinancialEvent`)
- `id` (String, PK, `cuid()`), `event_id` (String, Unique UUID), `correlation_id` (String), `event_type` (String), `entity_type` (String), `entity_id` (String), `schema_version` (Int, Default `1`), `payload` (Json), `created_at` (DateTime)

#### `ledger_entries` (`LedgerEntry`)
- `id` (String, PK, `cuid()`), `financial_event_id` (String, Unique), `correlation_id` (String), `event_type` (String), `entity_type` (String), `entity_id` (String), `entry_date` (DateTime)
- `cash_amount` (Float, Default `0`), `bank_amount` (Float, Default `0`), `gpay_amount` (Float, Default `0`), `credit_amount` (Float, Default `0`), `total_amount` (Float, Default `0`), `created_at` (DateTime)

#### `day_books` (`DayBook`)
- `id` (String, PK, `cuid()`), `business_date` (DateTime, Unique)
- `opening_cash_balance` (Float, Default `0`), `opening_bank_balance` (Float, Default `0`)
- `cash_sales_total` (Float, Default `0`), `bank_sales_total` (Float, Default `0`), `gpay_sales_total` (Float, Default `0`), `expense_total` (Float, Default `0`)
- `closing_cash_balance` (Float, Default `0`), `closing_bank_balance` (Float, Default `0`)
- `created_at` (DateTime), `updated_at` (DateTime)

#### `day_book_expense_entries` (`DayBookExpenseEntry`)
- `id` (String, PK, `cuid()`), `day_book_id` (String, FK -> `day_books.id`, `ON DELETE CASCADE`), `source_event_id` (String, Unique), `expense_type` (String), `entry_date` (DateTime), `amount` (Float), `description` (String, Nullable), `created_at` (DateTime)

#### `day_book_entries` (`DayBookEntry`)
- `id` (String, PK, `cuid()`), `entry_date` (DateTime), `entry_type` (String), `reference` (String, Nullable), `description` (String, Nullable), `debit` (Float, Default `0`), `credit` (Float, Default `0`), `created_at` (DateTime), `updated_at` (DateTime)

#### `cash_transfers` (`CashTransfer`)
- `id` (String, PK, `cuid()`), `date` (DateTime), `time` (String), `type` (String — `'CASH_TO_BANK'`, `'BANK_TO_CASH'`), `amount` (Float), `user_name` (String), `remarks` (String, Nullable), `created_at` (DateTime)

#### `party_credit` (`PartyCredit`)
- `id` (String, PK, `cuid()`), `party_id` (String, Nullable FK), `party_name` (String), `sale_id` (String, FK -> `outgoing_sales.id`, `ON DELETE CASCADE`), `amount` (Float), `status` (String, Default `"pending"`), `created_at` (DateTime), `updated_at` (DateTime)

#### `party_collections` (`PartyCollection`)
- `id` (String, PK, `cuid()`), `party_id` (String, Nullable FK), `party_name` (String), `collection_date` (DateTime)
- `cash_paid` (Float, Default `0`), `bank_paid` (Float, Default `0`), `gpay_paid` (Float, Default `0`), `total_amount` (Float), `remarks` (String, Nullable), `source_event_id` (String, Unique), `created_at` (DateTime), `updated_at` (DateTime)

#### `party_payments` (`PartyPayment`)
- `id` (String, PK, `cuid()`), `party_id` (String, Nullable FK), `party_name` (String), `payment_date` (DateTime)
- `cash_paid` (Float, Default `0`), `bank_paid` (Float, Default `0`), `gpay_paid` (Float, Default `0`), `total_amount` (Float), `remarks` (String, Nullable), `source_event_id` (String, Unique), `created_at` (DateTime), `updated_at` (DateTime)

#### `party_ledger` (`PartyLedger`)
- `id` (String, PK, `cuid()`), `party_id` (String, Nullable FK), `party_name` (String), `date` (DateTime), `time` (String, Nullable), `type` (String), `ref_id` (String), `description` (String), `payment_method` (String, Nullable), `debit_amount` (Float, Default `0`), `credit_amount` (Float, Default `0`), `balance` (Float, Default `0`), `created_at` (DateTime)

#### `employee_credit` (`EmployeeCredit`)
- `id` (String, PK, `cuid()`), `employee_name` (String), `amount` (Float), `reason` (String, Nullable), `expected_due_date` (DateTime, Nullable), `status` (String, Default `"pending"`), `created_at` (DateTime), `updated_at` (DateTime)

#### `other_credits` (`OtherCredit`)
- `id` (String, PK, `cuid()`), `name` (String), `amount` (Float), `reason` (String, Nullable), `expected_due_date` (DateTime, Nullable), `status` (String, Default `"pending"`), `created_at` (DateTime), `updated_at` (DateTime)

#### `expenses` (`Expense`)
- `id` (String, PK, `cuid()`), `expense_date` (DateTime), `expense_type` (String), `amount` (Float), `payment_mode` (String, Default `"CASH"`), `party_id` (String, Nullable FK), `party_name` (String, Nullable), `vehicle_id` (String, Nullable FK), `vehicle_number` (String, Nullable), `description` (String, Nullable), `source_event_id` (String, Unique), `created_at` (DateTime), `updated_at` (DateTime)

#### `fuel_purchases` (`FuelPurchase`)
- `id` (String, PK, `cuid()`), `date` (DateTime), `fuel_type` (String, Default `"DIESEL"`), `price_per_litre` (Float, Nullable), `qty_litre` (Float, Nullable), `amount` (Float), `paid_amount` (Float, Default `0`), `credit_amount` (Float, Default `0`), `is_can` (Boolean, Default `false`), `vehicle_id` (String, Nullable FK), `vehicle_number` (String, Nullable), `source_event_id` (String, Unique), `created_at` (DateTime), `updated_at` (DateTime)

#### `inventory_stock` (`InventoryStock`)
- `id` (String, PK, `cuid()`), `material_name` (String, Unique), `quantity` (Float, Default `0`), `unit` (String, Default `"TONS"`), `last_updated` (DateTime, Default `now()`)

#### `inventory_transactions` (`InventoryTransaction`)
- `id` (String, PK, `cuid()`), `stock_id` (String, FK -> `inventory_stock.id`, `ON DELETE CASCADE`), `date` (DateTime, Default `now()`), `type` (String), `quantity_change` (Float), `reference_id` (String, Nullable), `description` (String, Nullable), `created_at` (DateTime, Default `now()`)

#### `weighbridge_tickets` (`WeighbridgeTicket`)
- `id` (String, PK, `cuid()`), `ticket_number` (Int, Unique), `vehicle_number` (String), `vehicle_id` (String, Nullable FK), `party_id` (String, Nullable FK), `material_id` (String, Nullable FK)
- `ticket_type` (String, Default `"OUTGOING"`), `status` (String, Default `"FIRST_WEIGHT"`)
- `gross_weight` (Float, Nullable), `gross_time` (DateTime, Nullable), `tare_weight` (Float, Nullable), `tare_time` (DateTime, Nullable), `net_weight` (Float, Nullable)
- `linked_sale_id` (String, Unique Nullable), `linked_boulder_id` (String, Unique Nullable), `remarks` (String, Nullable), `created_at` (DateTime), `updated_at` (DateTime)
*(Note: Local uncommitted `v2.4.9` removed `WeighbridgeTicket` from `PULL_ORDER` & `DIRECT_PUSH_MODELS` in `sync-config.ts`, breaking `tests/sync-completeness.test.ts:30`; resolution tracked in Step `P4.1`.)*

#### `maintenance_records` (`MaintenanceRecord`)
- `id` (String, PK, `cuid()`), `vehicle_id` (String, FK -> `vehicles.id`, `ON DELETE CASCADE`), `date` (DateTime), `engine_hours` (Float), `service_type` (String), `description` (String, Nullable), `cost` (Float, Default `0`), `created_at` (DateTime), `updated_at` (DateTime)

#### `maintenance_schedules` (`MaintenanceSchedule`)
- `id` (String, PK, `cuid()`), `vehicle_id` (String, FK -> `vehicles.id`, `ON DELETE CASCADE`), `service_type` (String), `interval_hours` (Float, Nullable), `interval_days` (Int, Nullable), `next_due_hours` (Float, Nullable), `next_due_date` (DateTime, Nullable), `created_at` (DateTime), `updated_at` (DateTime)

#### `vehicle_stats` (`VehicleStats`)
- `id` (String, PK, `cuid()`), `vehicle_id` (String, Unique FK -> `vehicles.id`, `ON DELETE CASCADE`), `engine_hours` (Float, Default `0`), `created_at` (DateTime), `updated_at` (DateTime)

#### `audit_logs` (`AuditLog`)
- `id` (String, PK, `cuid()`), `entity_name` (String), `entity_id` (String), `action` (String), `payload` (String, Nullable JSON), `created_at` (DateTime)

#### `roles` (`Role`)
- `id` (String, PK, `cuid()`), `role_name` (String, Unique), `created_at` (DateTime), `updated_at` (DateTime)

#### `sync_state` (`SyncState`)
- `id` (String, PK, Default `"default"`), `last_synced_at` (DateTime, Default `'1970-01-01 00:00:00'`), `status` (String, Default `"IDLE"`), `last_error` (String, Nullable), `updated_at` (DateTime)

#### `global_settings` (`GlobalSettings`)
- `id` (String, PK, Default `"default"`), `quarry_name` (String, Default `"MBM Quarry"`), `gst_number` (String, Default `""`), `address` (String, Default `""`), `phone` (String, Default `""`), `default_printer` (String, Default `""`), `backup_folder` (String, Default `""`)
- `admin_pin` (String, Default `"8888"` — legacy column preserved per `GEMINI.md`, stripped from sync/audit on `c881066`, targeted for runtime retirement per `F10`)
- `delete_pin` (String, Default `"7711"` — legacy column preserved per `GEMINI.md`, stripped from sync/audit on `c881066`, targeted for runtime retirement per `F10`)
- `enable_weighbridge` (Boolean, Default `false`), `enable_fleet_maintenance` (Boolean, Default `false`), `enable_customer_portal` (Boolean, Default `false`), `enable_credit_locks` (Boolean, Default `false`), `updated_at` (DateTime)

### 2. Migration & Local Outbox Tables (`001` & `005`)

#### `schema_migrations` *(Runner DDL, non-Prisma)*
- `id` (String, PK) — e.g., `"001_baseline"`
- `version` (Int)
- `checksum` (String, Nullable)
- `applied_at` (DateTime, Default `CURRENT_TIMESTAMP`)

#### `device_identity` (`DeviceIdentity`, `005_outbox_foundation`)
- `id` (String, PK, Default `"default"`)
- `device_id` (String, Unique)
- `created_at` (DateTime, Default `now()`)

#### `sync_outbox_events` (`SyncOutboxEvent`, `005_outbox_foundation`)
- `id` (String, PK, `cuid()`)
- `event_id` (String, Unique)
- `device_id` (String)
- `entity_type` (String), `entity_id` (String), `operation` (String), `payload` (String)
- `status` (String, Default `"PENDING"`), `attempts` (Int, Default `0`), `last_error` (String, Nullable)
- `created_at` (DateTime, Default `now()`), `delivered_at` (DateTime, Nullable)

### 3. Repair-Branch Identity & Approval Tables (`c881066`: `006`–`008`)

*(Present on `repair/review-mbm-2026-11-10` @ `c881066`; absent on local `72dbe5c` until Phase `P0.5` reconciliation.)*

#### `app_users` (`AppUser`, `006_worker_identity`)
- Stores per-user desktop accounts (`EMP1`, `EMP2`, owner-authorized control principal) with scrypt-hashed PINs/passwords and zero email requirement (`D-017`).

#### `auth_sessions` (`AuthSession`, `006_worker_identity`)
- Stores persistent session tokens bound to `AppUser` for server-action `requireActor(sessionToken)` and `requireControlActor(sessionToken)` validation.

#### `app_meta` (`AppMeta`, `006_worker_identity`)
- Key-value metadata store holding `worker_enrollment_completed`, `CONTROL_PRINCIPAL_KEY`, and `website_approver_user:<supabase_uid>` local approver mappings (plus planned `quarry_site_id` = `"palakkad-main"`).

#### `change_requests` (`ChangeRequest`, `007_change_requests` + `008_change_request_fingerprint`)
- Stores queued sale edit/delete approval requests (`PENDING` / `APPROVED` / `REJECTED` / `APPLIED` / `CONFLICT`), proposed deltas, actor attribution (`requestedByName`, `decidedByName`), and `record_fingerprint` (`008`) for stale-snapshot conflict rejection (`F06`).

---

## Supabase Cloud (`MBM1` / `slgkzhchczgvfhryejqu`) State (As of 26 Nov 2026)

### Cloud-Only Sync Inbox
- **`sync_event_inbox`** (`supabase/migrations/20260827190147_phase4_party_outbox_pilot.sql`): Postgres deduplication table keyed by `(device_id, event_id)` (or `event_id` unique) used by `apply_outbox_event` / `apply_party_outbox_event` so duplicate deliveries are acknowledged without duplicate mutations.

### Current Availability & Provider Mutations (`9gz`–`9hr`, 10 Nov 2026)
- **Active Outage / Containment (`503 PGRST002`)**: PostgREST Data API was turned OFF during Nov 10 containment (`9gn`) and continued returning `503 PGRST002` (`"Could not query the database for the schema cache. Retrying."`) on Nov 12–13 even after `NOTIFY pgrst, 'reload schema'`. Requires Dashboard inspection (`R4-01`, Step `P1.2`).
- **Six Committed Provider Mutations (10 Nov 2026)**:
  1. **`9gz` (M1)**: Enabled RLS on all `33` existing public tables; revoked all `PUBLIC`/`anon`/`authenticated` table, `TRUNCATE`, `TRIGGER`, and RPC privileges.
  2. **`9hb` (M2)**: `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public` revoked `PUBLIC`/`anon`/`authenticated` default grants.
  3. **`9hc`–`9hd` (M3)**: Created dedicated technical sync user `mbm-desktop-sync@mbm.invalid` (`auth.users.id = b255ddd9-244b-46b7-a34e-dcbd0d5066d9`, ordinary `authenticated`, auto-confirmed, no approver membership).
  4. **`9hg` (M4)**: Granted narrow allowlist + RLS policies to UID `b255ddd9...` on **31 tables** (`29` sync-config tables + `audit_logs` + `sync_event_inbox` `SELECT`/`INSERT` only; `global_settings` restricted to safe columns excluding `admin_pin`/`delete_pin` and no `DELETE`; excluded `roles`, `sync_state`, `TRUNCATE`, `TRIGGER`).
  5. **`9hk` (M5)**: Switched `apply_outbox_event` and `apply_party_outbox_event` to `SECURITY INVOKER` restricted to technical sync UID `b255ddd9...`, rejecting `global_settings` / credential fields.
  6. **`9hq`–`9hr` (M6)**: Committed Q2 Approval Bridge & Website Read Layer.

### Cloud Catalog Summary (`36` Public Tables / `417` Columns / `6` Views / `5` RPCs)
- **36 Public Tables** (`36/36` RLS enabled, `0` `anon` grants):
  - `33` core/sync/inbox tables (mirroring baseline ERP tables + `sync_event_inbox`)
  - **`3` Q2 Approval Bridge RLS Tables** (currently `0` rows):
    - `website_approver_principals (supabase_user_id, principal_id, display_name, active)` — **currently `0` rows**; `VIJAI` & `AJAI` Supabase Auth accounts also not yet provisioned (`P1.4`).
    - `website_change_requests`
    - `website_decision_intents`
- **6 Public Views**:
  - `website_approval_requests` (`security_invoker = true`)
  - `5` read-only Owner Dashboard `website_*` views (`security_barrier = true, security_invoker = false`) replacing direct table reads (`WS-01`–`WS-04`).
- **5 Public RPCs**:
  - Sync (`SECURITY INVOKER`, gated to `b255ddd9...`): `apply_outbox_event`, `apply_party_outbox_event`
  - Q2 Approval Queue (`9hr`): `submit_change_request_decision`, `website_claim_decision`, `website_acknowledge_decision`
- **Historical Drift**: `supabase/schema-contract-deviations.json` tracks legacy `timestamp without time zone` vs `timestamptz` and nullable `weighbridge_tickets` column deviations, to be reconciled via additive SQL migrations only (`P1.3`).
