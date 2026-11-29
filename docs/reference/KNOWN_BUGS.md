---
type: reference
moc: "[[HOME]]"
last_updated: "2026-11-28"
---

# MBM Quarry ERP — Known Bugs & Edge Cases

> **Related**: [[HOME]] · [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[WORKFLOW_DEBUG]] · [[MASTER_CODEBASE_AUDIT_REPORT]] · [[RELEASE_NOTES]] · [[AI_HANDOFF]]

## Phases 2–4 Remediation Update (28 Nov 2026 — `remediation/v2.5-release-prep` @ `aa47b5f`)

On branch `remediation/v2.5-release-prep` (`aa47b5f`), the local desktop ERP remediation items below have been **implemented and verified locally** (`71` Vitest files / `434` tests, `tsc`, `lint`, `next build`, `validate-build.js`), awaiting live Supabase E2E (`P1.2`–`P1.5`) & Windows installer QA (`P6`–`P7`):
- `ISS-10`, `F04`, `F05`, `F06`, `F08b`, `INFRA-02`, `INFRA-04`, `UI-01`, `UI-02`, `UI-03`, `PERF-01`, `CONC-01`, and `R5-01..03, 05..09` policy gates.
- Still open externally / in later phases: `INFRA-01` (`P1.2`–`P1.4` Supabase `503 PGRST002` & owner provisioning), `INFRA-03` (`P0.1` Drive `BusinessPrivate` lockdown; `/api/test` retired `410` locally), `WS-01`–`WS-04` (Phase 5 `MBM-Owner-Dashboard` promotion), `ANDROID-ANON` (Stage 2 / Phase 8), and `R5-04` GST accountant confirmation. See [[AI_HANDOFF]].

## Active Issues (Historical Baseline 26 Nov 2026 Reference Register)

> **Snapshot Context**: As of **26 November 2026**, production (`v2.4.8` @ `72dbe5c`) and local `e:\project\MBM1` (`main` + uncommitted `v2.4.9` sync exclusion) diverge from GitHub `repair/review-mbm-2026-11-10` (`c881066`, last code commit `61ad321`) and two unpublished local candidate sets (Nov 13 4-file ZIP in `ai transfer/` and Nov 16 11-file candidate + 4-file runner, **not** pushed to GitHub). Items marked **FIXED (bounded)** are patched in `c881066` / Nov 16 candidate tests only and remain **OPEN on `main` (`72dbe5c`)** and unverified on live Windows + Supabase E2E. See [[REMEDIATION_PLAN_2026_11]] for full step-by-step remediation.

### A. Issue Register (`ISS-01` – `ISS-12`)

1. **`ISS-01` — Dashboard cash disagrees with Day Book after later customer collection** (`src/lib/domain/dashboard/service.ts`, `daybook/service.ts`, `payment-summary.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `72dbe5c` ignores `PartyCollection`/`PartyPayment`/`CashTransfer`/paymentMode in Day Book closing cash. `c881066` adds `paymentCashBook()` and reads `latestDayBook.closingCashBalance`; unverified on Windows + cloud roundtrip.
2. **`ISS-02` — Selected party Current Balance heading stale after write & native print closing `0`/unverified** (`party-ledger-page.tsx`, `src/lib/party-selection.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `72dbe5c` retains stale click-time `selectedParty`. `c881066` adds `resolveSelectedPartyAfterRefresh` and `summaryStale` export/print gates; unverified on live quarry print flow.
3. **`ISS-03` — Sync push: FK-held deletion returns false IDLE and push cursor jumps past it** (`src/lib/sync/sync-service.ts`)
   - **Status**: `OPEN` on `72dbe5c` (disproving historical `KB-028` baseline claim) | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` fixes cursor advance via `recordSkippedTime()`, `SAFETY_WINDOW_MS = 0`, and `_lastHeldLogs`. Live Supabase verification blocked by `503 PGRST002`.
4. **`ISS-04` — Sync push: deletion-marker `audit_logs` upsert fails yet push returns IDLE & advances cursor** (`src/lib/sync/sync-service.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` holds push cursor behind failed audit upserts/acks; live Supabase verification blocked by `503 PGRST002`.
5. **`ISS-05` — Sync pull: failed table fetch + shared `pull_state` cursor strands earlier records** (`src/lib/sync/sync-service.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` gates `finalPullCursor` behind `errorsList.length === 0`.
6. **`ISS-06` — Worker ledger: backdated entry corrupts chronological running balances** (`src/app/actions/employees.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` computes starting offset `(employee?.balance ?? 0) - sum(deltas)` in `getEmployeeLedger` chronologically.
7. **`ISS-07` — Sync push: local `auditLog.findMany` failure strands deletion behind healthy later records** (`src/lib/sync/sync-service.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` sets `auditReadFailed` watermark pin via `recordSkippedTime`.
8. **`ISS-08` — Day Book shows zero for worker-expense day due to local-midnight vs UTC key mismatch** (`business-date.ts`, `employees.ts`, `expenses.ts`, `fuel.ts`, `daybook/service.ts`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` standardizes UTC-midnight Day Book keys and local-day bounds via `business-date.ts` (legacy mis-keyed rows are intentionally left unmigrated).
9. **`ISS-09` — Sync UI: persistent pending count (`149` TEXT `updated_at` bootstrap rows + `3` parked outbox rows) & reconnect auto-delivery** (`legacy-pending.ts`, `reconnect-delivery.ts`, `app-shell.tsx`)
   - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
   - **Details**: `c881066` adds `findLegacyRowsAfter`, `isActiveOutboxEntity`, and `deliverPendingOnPoll`.
10. **`ISS-10` — Startup/concurrency `SQLITE_BUSY` (code 5) & `P1008` during migration v1 & concurrent writes** (`migrations/runner.ts`, `src/lib/prisma.ts`, `weighbridge.ts`, `reports/service.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `PARTIAL` on `c881066` & Nov 16 candidate
    - **Details**: `c881066` adds `retryDatabaseBusy` + pinned `$transaction` in `runner.ts`, **but `src/lib/prisma.ts` still lacks `PRAGMA busy_timeout = 5000`, `PRAGMA journal_mode = WAL` (`$queryRawUnsafe`), and `?connection_limit=1`**, and Nov 16 `weighbridge.ts` queue is unbounded.
11. **`ISS-11` — `Expense.sourceEventId` vs `FinancialEvent.eventId` identity divergence** (`expenses.ts`, `fuel.ts`, `emitter.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `PARTIAL (compensated)` on `c881066`
    - **Details**: `deleteExpense` matches `[id, row.sourceEventId, eventIdToDelete]`, whereas `deleteFuelPurchase` (`fuel.ts`) still matches only `financialEvent.eventId`, and inserts still create differing UUIDs.
12. **`ISS-12` — Expense & fuel edit server-side auth gap** (`expenses.ts`, `fuel.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`
    - **Details**: `c881066` enforces `requireActor` + `verifyEditPassword` on `expenses.ts` and `fuel.ts` edits; dependent on worker enrollment completion in production.

### B. Audit Findings (`F03` – `F14`, incl. `9bu` `F-1..F-6, F-8`) & Scope (`T21`)

13. **`F03` — Destructive `purgeNonGstSales` (RAID Mode bulk purge)** (`src/app/actions/sales.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `FIXED` on `c881066` (retired; returns error and deletes 0 rows).
14. **`F04` — Claimed immutable financial history & missing top-level `actor` column** (`prisma/schema.prisma`, `expenses.ts`, `fuel.ts`, `decision-service.ts`, `audit/service.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `PARTIAL` on `c881066` (`ChangeRequest` appends `SALE_CORRECTED`, but `expenses.ts`/`fuel.ts` still mutate `FinancialEvent` directly and `FinancialEvent`/`AuditLog` lack top-level `actor` columns).
15. **`F05` — Automatic cloud retention purge (`3d`/`30d`) & unguarded local `purgeOldAuditLogs`** (`sync-service.ts`, `admin.ts`, `daybook-actions.ts`)
    - **Status**: `OPEN` on `72dbe5c` (`pushSync()` purges unconditionally) | `FIXED (fail-closed pause)` on `c881066` (`RETENTION_POLICY_REQUIRED`, awaiting `R5-01` policy sign-off).
16. **`F06` — Edited sales vs event replay, negative balances/refunds & approved `DELETE` apply** (`decision-service.ts`, `sales.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `PARTIAL` on `c881066` (causal chain + `recordFingerprint` `008` enforced, but approved `DELETE` refuses apply `"This operation is not implemented"`; awaits `R5-03`).
17. **`F07` — Payment-mode accounting completeness (cash/bank/GPay expenses, supplier payments, two-sided transfers)** (`payment-summary.ts`, `cash-movements.ts`, `daybook/service.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066`.
18. **`F08a` — Master entity upserts (`Party`/`Vehicle`) outside `$transaction`** (`sales.ts`, `purchases.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `FIXED (bounded)` on `c881066` (moved inside `runTx`).
19. **`F08b` — Over-collection guard (`PartyCollection` exceeding outstanding receivable)** (`src/app/actions/credits.ts`)
    - **Status**: `OPEN` across `72dbe5c`, `c881066`, and Nov 16 candidate (`savePartyCollection` does not validate `totalAmount <= outstanding`; awaits `R5-02`).
20. **`F09` — Transactional outbox cutover incomplete (`5` `MIGRATED` / `24` `DEFERRED`) & in-memory `delivery-gate.ts`** (`delivery-gate.ts`, `cutover-manifest.ts`)
    - **Status**: `OPEN` across all branches (`_deliveryModes = {}` defaults all 29 models to `"legacy"` with zero production `setDeliveryMode()` callers).
21. **`F10` (`9bu` `F-1`..`F-6`, `F-8`; *note: no `F-7` in Doc 1*) — Access control, plaintext PINs, audit gaps & missing production enrollment UI** (`auth.ts`, `identity/*`, `users.ts`, `settings.ts`, `weighbridge.ts`, `daybook_offline.ts`, `employees.ts`)
    - **Status**: `ALL OPEN` on `72dbe5c` | `PARTIAL` on `c881066` & Nov 16 candidate:
      - `F-1` / `F-5`: `requireActor` added on core actions, missing on `weighbridge.ts` (`c881066`, fixed in unpublished Nov 16) and `daybook_offline.ts` opening balances.
      - `F-2` / `F-6`: `updateGlobalSettings` & `admin.ts`/backup endpoints gated by `requireControlActor` (`c881066`).
      - `F-3`: `stripCredentialFields` strips PINs from outbound sync/audit (`c881066`), but `global_settings.admin_pin`/`delete_pin` columns remain.
      - `F-4`: `sales.ts:407-417` fails closed on audit error, but warn-only/swallowed audit `catch` blocks remain in `expenses.ts`, `fuel.ts`, `purchases.ts`, `credits.ts`, `employees.ts`, and audits are missing on `weighbridge.ts`, `daybook_offline.ts` opening balance, and `saveEmployeeLedgerEntry`.
      - `F-8`: In-memory lockout Maps (`auth.ts:4, 47`), hardcoded `"8888"`/`"7711"` defaults, and **missing production First-Run Enrollment UI/action** (`saveUser()` throws in `NODE_ENV=production` and nothing provisions `CONTROL_PRINCIPAL_KEY` or `EMP1`/`EMP2`).
22. **`F11` — Hardcoded flat `5%` GST engine (`2.5%` CGST + `2.5%` SGST)** (`src/lib/sales-engine.ts`)
    - **Status**: `OPEN` across all branches (awaits `R5-04`).
23. **`F12` — Date-key timezone inconsistencies & `Float` money columns** (`business-date.ts`, `prisma/schema.prisma`, `reports/service.ts`)
    - **Status**: `OPEN` on `72dbe5c` | `PARTIAL` on `c881066` (`business-date.ts` fixes new writes/queries; `schema.prisma` retains IEEE 754 `Float` columns per `GEMINI.md`; integer-paise arithmetic discipline & historical row boundary remain to be finalized).
24. **`F13` — Owner Website integration & parity gap** (`MBM-Owner-Dashboard` `cee3e40` vs `7038ab0`, `src/lib/website/provider-adapter.ts` & `decision-bridge.ts`)
    - **Status**: `OPEN` live (`cee3e40` on Vercel; ERP `websiteProviderTransport` unwired on `c881066`).
25. **`F14` — Stale/contradictory repository documentation** (`e:\project\MBM1\docs/`)
    - **Status**: `PARTIAL / IN PROGRESS` (Milestone 2 Nov 2026 doc synchronization across `handoff/`, `database/`, `decisions/`, `reference/`, `domain/`).
26. **`T21` — Multi-quarry / multi-tenant isolation missing (`quarry_id` / `tenant_id`, `"default"` singletons)** (`prisma/schema.prisma`, `apply_outbox_event`)
    - **Status**: `OPEN` across all branches (awaits `R5-09` single-quarry Palakkad launch gate + site-lock guard).

### C. Owner Dashboard (`WS-01`–`WS-04`), Android (`ANDROID-ANON`), & Infrastructure

27. **`WS-01` — Owner Dashboard `party_ledgers` table typo & missing `website_party_ledger` / `ERP_TABLES.partyLedger` cleanup** (`MBM-Owner-Dashboard`)
    - **Status**: `OPEN` on live `cee3e40` | `FIXED` on `7038ab0` (`website_*` views), with unused `ERP_TABLES.partyLedger` constant remaining in `erp-read-contract.ts:2`.
28. **`WS-02` — Error-to-zero (`0`) silent fallbacks & missing pagination** (`MBM-Owner-Dashboard`)
    - **Status**: `OPEN` on live `cee3e40` | `FIXED` on `7038ab0` (fail-closed `status: 'unavailable'`, 20×500 pagination), **not deployed**.
29. **`WS-03` — Client timezone/float math, hardcoded `CFT`/`Tons` labels & `monthlyDifference` float drift** (`MBM-Owner-Dashboard`)
    - **Status**: `OPEN` on live `cee3e40` | `PARTIAL` on `7038ab0` (`Asia/Kolkata` + `BigInt` `moneySum` added, but `page.tsx:23` `monthlyDifference` still subtracts JS floats and `CFT`/`Tons` labels are hardcoded in `page.tsx`, `sales/page.tsx`, `boulder/page.tsx`).
30. **`WS-04` — Email/password login, unverified `/customer/*` portal & `websiteMembership()` binding gap** (`MBM-Owner-Dashboard`)
    - **Status**: `OPEN` on live `cee3e40` | `PARTIAL` on `7038ab0` (username login `JUDAH`/`VIJAI`/`AJAI`, `/approvals`, `/api/owner/*`, closed `/customer/*`, scoped `logout()`, **but `src/lib/approvals/identity.ts:7-10` `websiteMembership()` lacks `ownerPrincipalAllows()` check**, stale root `supabase_rls_setup.sql` remains, and `7038ab0` is **not deployed**).
31. **`ANDROID-ANON` — `Mbm-android-app @ 8bb150d1` unauthenticated `ANON_KEY` direct table access, USD `$`, placeholders** (`Mbm-android-app`)
    - **Status**: `OPEN` on public `main` (`8bb150d1`); private Nov 10 V4 auth archive exists only in Google Drive (`1-y_4Vzx5l-F1fYvQPG8fwmhSlrlIClRe`), unpublished & untested (`R5-10` recommends deferring until Desktop + Dashboard live).
32. **`INFRA-01` — Supabase `MBM1` REST `503 PGRST002` & unprovisioned Owner Auth / `website_approver_principals`** (`slgkzhchczgvfhryejqu`)
    - **Status**: `OPEN` (Data API disabled since Nov 10 `9gn` containment; `0` rows in `website_approver_principals`; `0` Auth accounts for `VIJAI`/`AJAI`; blocks live sync and Owner Dashboard `7038ab0`).
33. **`INFRA-02` — `package.json` `extraResources` & `desktop/main.js` packaging/lifecycle breaks** (`package.json:116-123`, `desktop/main.js:249-261, 402-427, 454-457, 501-505, 617-624` on `c881066`)
    - **Status**: `OPEN` (`86931b0` deleted `prisma/local.db` & `.env.production` from git, yet `package.json` still lists both in `extraResources`, breaking `validate-build.js`, and `desktop/main.js` still copies/checks `standalone/prisma/local.db`, lacks `'second-instance'` focus handler, and kills `nextProcess` synchronously on `will-quit`; `c881066` fixed `VACUUM INTO` backups `FULL66`).
34. **`INFRA-03` — Unauthenticated `/api/test` (`e.stack` leak) & Google Drive `BusinessPrivate` public inheritance exposure** (`src/app/api/test/route.ts`, Drive `18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`)
    - **Status**: `OPEN` (`c881066` retired `/api/test-sync` with `410`, but `/api/test` still runs `listVehicles()` without auth and exposes `e.stack`; Drive `BusinessPrivate` returns HTTP 200 anonymously with 3 private vehicle CSVs & 4 daybook JPGs).
35. **`INFRA-04` — CI & Vitest entrypoint gaps + Nov 16 unpublished archive gap** (`vitest.config.mts`, `.github/workflows/ci.yml`, `ai transfer/`)
    - **Status**: `OPEN` (local `npx vitest run` **FAILS** on `tests/sync-completeness.test.ts:30` due to uncommitted `v2.4.9` `WeighbridgeTicket` removal; `vitest.config.mts` runs only 2 files; `ci.yml` triggers only on `main` and skips 20+ isolated `tests/*/` suites and the unpublished Nov 16 67-test runner).

### D. UI, Reporting, & Concurrency Gaps

36. **`UI-01` — `FleetPage` is a static placeholder** (`src/components/modules/fleet-page.tsx:1-61`)
    - **Status**: `OPEN` everywhere (`72dbe5c`, `c881066`, Nov 16); `activeTab` toggles CSS classes only with zero forms or server actions for `MaintenanceRecord`, `MaintenanceSchedule`, or `VehicleStats`.
37. **`UI-02` — `ReportPage` Print View renders raw JSON** (`src/components/modules/report-page.tsx:27, 110-117`)
    - **Status**: `OPEN` everywhere (`<pre>{JSON.stringify(data, null, 2)}</pre>` for Daily Closing Report & Party Statement).
38. **`UI-03` — `PartyCredit` / `listPartyCollectionSummary()` / `credit-pages.tsx` & unmounted `PartyCreditPage`** (`src/app/actions/credits.ts`, `src/components/modules/credit-pages.tsx`, `src/app/credit/list/page.tsx`)
    - **Status**: `OPEN` on `72dbe5c` (`NaN` in Excel + ignored `{ success: false }`), `PARTIAL` on `c881066` (`credit-pages.tsx` throws on error, but `listPartyCollectionSummary()` still omits `totalCredit`/`collected`), `FIXED (unpublished)` in Nov 16 `party-summary.ts` CTE; `PartyCreditPage` remains unmounted legacy (`credit/list/page.tsx` mounts `<PartyLedgerPage />`).
39. **`PERF-01` — `getReportData()` 8-way `Promise.all` snapshot tear & rejected `BEGIN IMMEDIATE` trial** (`src/lib/domain/reports/service.ts`)
    - **Status**: `OPEN` (`72dbe5c`/`c881066` suffer `-17.50` `partyCredit - partyCollection` bug; Nov 16 `party-summary.ts` fixes summary math `132.50`/`17.50`/`150`, **but 8-section `Promise.all` tear (`17.50` vs `122.50`) remains OPEN** and `BEGIN IMMEDIATE` was rejected in `DEVLOG:502`; requires single pinned WAL read `$transaction(tx)`).
40. **`CONC-01` — Weighbridge negative-net clamping, second-weight/void race & unbounded FIFO queue** (`src/app/actions/weighbridge.ts`, `weighbridge-forms.tsx`, `src/lib/validators/schemas.ts`)
    - **Status**: `OPEN` on `72dbe5c` & `c881066` (`Math.max(0, netWeight)`, unguarded concurrent second-weight/void, 5-retry `createWeighbridgeTicket` starvation, `optionalNumber` turning negatives to `null`); Nov 16 candidate adds auth, negative-net refusal, and conditional `FIRST_WEIGHT` update, **but its FIFO allocation queue is unbounded (no max depth, timeout, or cancellation)** and remains unpublished.

## Resolved Issues (Historical Baseline v1.x – v2.4.x)

### Category 1: Type Safety & Linting Bugs

#### KB-011: Dishonest Serialization Signature (`serialize<T>(value: T): T`)
**Severity**: Critical (Resolved)  
**Description**: All 11 Server Action files under `src/app/actions/` define `serialize<T>(value: T): T`. The type signature claims to return the input model type (e.g. Prisma `OutgoingSale` with `Date` fields), but runtime converts `Date` to ISO `string`. TypeScript believes return objects contain `Date` instances, hiding client runtime string/Date bugs.  
**Resolution**: Replaced local `serialize` functions with a single shared `Serialized<T>` generic utility type in `src/lib/utils/serialize.ts` and updated action imports.

#### KB-012: Double Type Casts (`as unknown as TargetType`) Hiding API Schema Mismatches
**Severity**: High (Resolved)  
**Description**: 18 instances across UI components (`boulder-purchases-page.tsx`, `credit-pages.tsx`, `sales-page.tsx`, etc.) use double type casting (`(await listSales()) as unknown as SaleRow[]`) to bypass TypeScript compiler checks. Hides database and action return schema mismatches during build.  
**Resolution**: Define explicit DTO response types for Server Actions (`Serialized<PrismaType>`) and consume them directly in components without casting.

#### KB-013: Explicit Type Suppression Aliases (`type Row = any`)
**Severity**: High (Resolved)  
**Description**: `employees-page.tsx`, `fuel-management-page.tsx`, and `vehicle-expenses-page.tsx` define component-level row types as `any` (e.g. `type EmployeeRow = any;`), disabling autocomplete and type validation for entire page modules.  
**Resolution**: Replace `any` aliases with strict TypeScript interfaces matching domain models.

#### KB-014: Copy-Paste Unused Imports/Vars Header Across Server Actions (267 ESLint Errors)
**Severity**: Medium (Resolved)  
**Description**: A ~25-import boilerplate header was copy-pasted across all 11 Server Action files, importing unused domain engines, types, and helpers, generating 267 `@typescript-eslint/no-unused-vars` ESLint errors.  
**Resolution**: Run `npx eslint --fix` and purge unused imports/helpers across `src/app/actions/`.

#### KB-015: Untyped `(window as any).electron` & `tx: any` Transaction Client
**Severity**: Medium (Resolved)  
**Description**: Electron context bridge API is accessed via `(window as any).electron` across 5 UI files, and `tx: any` is used for Prisma transactions in inventory service without type declarations.  
**Resolution**: Create `src/types/global.d.ts` for `window.electron` and type transaction clients as `Prisma.TransactionClient`.

#### KB-016: Unhandled Null/Undefined Array Guarding in DayBook UI
**Severity**: Medium (Resolved)  
**Description**: `day-book-page.tsx:273` evaluates `data?.transfers?.length === 0`. When loading or `data` is undefined, `undefined === 0` evaluates to `false`, bypassing the empty state check and invoking `data?.transfers?.map(...)`.  
**Resolution**: Use nullish coalescing default: `const transfers = data?.transfers ?? [];`.

---

### Category 2: Schema, Database & Server Actions Bugs

#### KB-017: Infinite Recursion Stack Overflow Crash in `purchases.ts` `runTx`
**Severity**: Critical (Resolved)  
**Description**: In `src/app/actions/purchases.ts` line 136, `runTx` calls `return await runTx(txFn);` recursively without calling `db.$transaction`. Any call to `saveIncomingBoulder` or `deleteIncomingBoulder` causes a server stack overflow crash (`RangeError: Maximum call stack size exceeded`).  
**Resolution**: Replaced self-call with `return await db.$transaction(txFn);`.

#### KB-018: Missing Raw SQLite Column `vehicles.engine_hours` in Bootstrap DDL
**Severity**: Critical (Resolved)  
**Description**: `Vehicle.engineHours` is defined in `prisma/schema.prisma`, but `CREATE TABLE vehicles` and `ensureSQLiteColumn` in `src/lib/bootstrap.ts` omit `engine_hours`. Querying `engineHours` via Prisma on SQLite crashes with `SQLITE_ERROR: no such column: engine_hours`.  
**Resolution**: Added `engine_hours REAL` to `CREATE TABLE vehicles` and `ensureSQLiteColumn` in `bootstrap.ts`.

#### KB-019: Supabase Cloud Schema & Sync Config Desynchronization
**Severity**: High (Resolved)  
**Description**: `weighbridge_tickets`, `maintenance_records`, `maintenance_schedules`, and `vehicle_stats` tables exist locally in Prisma/SQLite but are missing from `SYNC_MODEL_CONFIG` in `src/lib/sync/sync-config.ts` and `docs/supabase_schema.sql`. Data created locally in these tables will never sync to cloud.  
**Resolution**: Updated `docs/supabase_schema.sql` and registered missing models in `SYNC_MODEL_CONFIG` & `PULL_ORDER`.

#### KB-020: Un-Transactional Multi-Step Master Entity Mutations (Partial Commit Risk)
**Severity**: High (Resolved)  
**Description**: `saveSale` (`sales.ts`) and `saveIncomingBoulder` (`purchases.ts`) execute `upsertPartyByName` and `upsertVehicleByNumber` outside `$transaction`. If the transaction rolls back, Party/Vehicle creations remain saved, creating orphan master records.  
**Resolution**: Passed `tx` into `upsertPartyByName(tx, ...)` and `upsertVehicleByNumber(tx, ...)` within the single atomic transaction.

#### KB-021: Complete Lack of Runtime Input Validation (Missing Zod Schemas)
**Severity**: High (Resolved)  
**Description**: Server Actions across `sales.ts`, `expenses.ts`, `credits.ts`, `weighbridge.ts`, `purchases.ts` accept untyped `any` or unchecked interfaces. Malformed dates, negative amounts, or invalid types reach the DB without validation.  
**Resolution**: Implement shared Zod validation schemas for all Server Action payloads and validate via `schema.parse(input)`.

#### KB-022: Weak Action Authorization & Missing Delete PIN Verification
**Severity**: High (Resolved)  
**Description**: `deleteIncomingBoulder`, `deletePartyCollection`, `deletePartyPayment`, and `resetSyncQueue` omit edit PIN verification. `verifyEditPassword` in `auth.ts` has no rate-limiting or lockout logic.  
**Resolution**: Enforced PIN verification on destructive actions and added an in-memory brute-force rate limiter (5 attempts / 10 mins).

#### KB-023: Direct Internal Exception & Schema Exposure to Client UI
**Severity**: Medium (Resolved)  
**Description**: Server actions catch errors and return `{ success: false, message: error.message }`, leaking raw SQL query text, table names, and database constraint details directly to client UI.  
**Resolution**: Created shared `sanitizeError()` utility in `src/lib/utils/sanitize-error.ts` that pattern-matches against sensitive DB/ORM terms (Prisma codes, SQL keywords, SQLite errors) and replaces them with safe fallback messages. Applied to `admin.ts`, `database.ts`, `settings.ts`, and `tally.ts`.

#### KB-024: Orphaned DayBook Expense Entries & Missing DayBook Recalculation on Expense Delete
**Severity**: Medium (Resolved)  
**Description**: `deleteExpense` in `expenses.ts` deletes `Expense` and `FinancialEvent` records but omits deleting associated `DayBookExpenseEntry` records and fails to trigger `recalculateDayBook`. Deleted expenses remain in daybook totals.  
**Resolution**: Deleted matching `DayBookExpenseEntry` by `sourceEventId` and invoked `recalculateDayBook(tx, dayBook)`.

#### KB-025: Concurrency Race Condition on Weighbridge Ticket Sequence Generation
**Severity**: Medium (Resolved)  
**Description**: `createWeighbridgeTicket` queried `_max: { ticketNumber: true }` non-atomically outside `$transaction`. Concurrent requests could read the same max sequence number and fail with Prisma unique constraint error `P2002`.  
**Resolution**: Refactored `createWeighbridgeTicket` in `src/app/actions/weighbridge.ts` to wrap `_max.ticketNumber` calculation and ticket creation in `prisma.$transaction(async (tx) => ...)` and added an optimistic retry loop (up to 5 retries) catching `P2002` collisions.

#### KB-026: Missing Database Indexes on Frequently Queried Models
**Severity**: Medium (Resolved)  
**Description**: Missing indexes on `AuditLog` (`createdAt`, `action`), `EmployeeCredit`, `OtherCredit`, `PartyLedger` (`refId`), and `WeighbridgeTicket` (`createdAt`, `vehicleId`, `partyId`), causing full table scans.  
**Resolution**: Added `@@index` annotations to `prisma/schema.prisma` and corresponding `CREATE INDEX IF NOT EXISTS` statements to `bootstrap.ts` for all identified models.

#### KB-027: N+1 Query Loop in Party Balance Aggregation (`listPartiesWithBalances`)
**Severity**: Low (Resolved)
**Description**: `listPartiesWithBalances` in `credits.ts` executes an individual `db.partyLedger.findFirst(...)` query in a JS loop per party (201 queries for 200 parties).  
**Resolution**: Fetch latest ledger balances for all parties in a single batch query using SQLite `ROW_NUMBER()`.

#### KB-028: Eternal Sync Loop, Weighbridge Tickets Fetch Failure & PostgREST Integer Syntax Error *(Qualified / Partially Reopened by ISS-03, ISS-04, ISS-05, ISS-07)*
**Severity**: Critical (Historical Fix — Baseline Claim Disproved by Nov 2026 Audit)  
**Description**: Fetch failure for `weighbridge_tickets`, `@map("ticket_type")` column mismatch, or PostgREST integer syntax error caused by numeric string concatenation on `ticketNumber` caused uncaught top-level exceptions in `pushSync()` and `pullSync()`, exiting before database sync cursors (`lastSyncedAt`) could be saved. The UI background polling loop (10s) continuously re-executed the failing sync requests indefinitely.  
**Resolution & Nov 2026 Qualification**:
- **Historical Milestones 1–4**: Added `weighbridge_tickets`, `maintenance_records`, `maintenance_schedules`, and `vehicle_stats` to `schema_pg.prisma`, added `@map("ticket_type")`, introduced 3-tier error boundaries, `PUSH_PRIORITY` / `PULL_ORDER`, and `earliestSkippedTime` / `SAFETY_WINDOW_MS = 10000`.
- **Nov 2026 Audit Qualification (`ISS-03`–`ISS-05`, `ISS-07`)**: The `72dbe5c` (`v2.4.8`) baseline claim that skipped FK-held deletes and failed table fetches never lose or strand records was **disproved**: `72dbe5c` still returned false `IDLE` and jumped the push/pull cursor past FK-held deletes (`ISS-03`), failed `audit_logs` deletion markers (`ISS-04`), failed table pulls (`ISS-05`), and local `auditLog.findMany` errors (`ISS-07`). Bounded fixes (`recordSkippedTime`, `SAFETY_WINDOW_MS = 0`, `errorsList.length === 0` pull gate, `auditReadFailed` watermark pin) were implemented on `repair/review-mbm-2026-11-10` (`c881066`) and pass isolated diagnostic tests, but remain unverified on live Windows + Supabase E2E due to `503 PGRST002`.

#### KB-029: Missing database indexes on Supabase PostgreSQL
**Severity**: High (Resolved)
**Description**: Nine index annotations were missing in the cloud PostgreSQL schema compared to SQLite, resulting in query latency during synchronization lookup tasks.
**Resolution**: Appended matching `@@index` annotations to `prisma/schema_pg.prisma` and generated the index deployment SQL DDL script.

#### KB-030: Inconsistent sequence ceilings and engine hour validation checks
**Severity**: Medium (Resolved)
**Description**: Forms used differing sequence limits (50 vs 100 pages), and Zod validator parameters allowed negative values for engine hours.
**Resolution**: Aligned `sales-entry-form.tsx` sequence thresholds to 100 pages, and adjusted `schemas.ts` `optionalNumber` transformer to strictly enforce positive non-negative values.

---

### Category 3: React, UI & Hydration Bugs

#### KB-006: Root `<html>` Hydration Warning with `next-themes`
**Severity**: High (Resolved)  
**Description**: `src/app/layout.tsx` lacks `suppressHydrationWarning` on the `<html>` root element. When `ThemeProvider` from `next-themes` updates `class="dark"` / `class="light"`, Next.js logs client-side hydration class mismatch warnings.  
**Resolution**: Added `suppressHydrationWarning` to `<html lang="en" ... suppressHydrationWarning>` in `src/app/layout.tsx`.

#### KB-007: Client Components Importing Prisma Runtime Directly
**Severity**: High (Resolved)  
**Description**: `src/app/weighbridge/pending-tickets-table.tsx` and `weighbridge-forms.tsx` import `{ WeighbridgeTicket } from "@prisma/client"` without `import type`, pulling server-side Prisma binary runtime code into the browser JavaScript bundle.  
**Resolution**: Converted to `import type { WeighbridgeTicket } from "@prisma/client"`.

#### KB-008: Non-Deterministic Date Evaluation in `useState` Initializer
**Severity**: Medium (Resolved)  
**Description**: `src/app/tally/tally-export-dashboard.tsx` evaluates `new Date()` directly inside `useState` default parameters at SSR time, triggering text hydration mismatches across day/timezone boundaries.  
**Resolution**: Wrapped initial date calculations in client-side mounted guards.

#### KB-009: Missing Accessibility `aria-label` / Form `id` Bindings
**Severity**: Medium (Resolved)  
**Description**: 55 form input, textarea, and checkbox controls across transaction forms and settings forms lack `id` matching `<label htmlFor>` or explicit `aria-label` attributes. Icon action buttons missing accessible text labels.  
**Resolution**: Add explicit `id` / `htmlFor` bindings or `aria-label` to all interactive form controls.

#### KB-010: Mobile UI Layout Squishing & Missing Responsive Grid Breakpoints
**Severity**: High (Resolved)  
**Description**: `src/components/app-shell.tsx` uses a fixed `grid-cols-5` layout for the mobile bottom nav on viewports <375px, and components (`dashboard.tsx`, `fuel-management-page.tsx`) use `grid-cols-2` without `grid-cols-1 sm:grid-cols-2`, causing element squishing and text overflow on mobile screens.  
**Resolution**: Use mobile-first breakpoints (`grid-cols-1 sm:grid-cols-2`) and responsive flex wrappers.

---

## Older Baseline Issues

### KB-001: Windows Production Build Missing
**Severity**: High (Resolved)
The only packaged build is a macOS `.dmg`. A Windows `.exe` / `nsis` installer has not been produced yet.  
**Resolution**: Run `npm run electron:package` on a Windows machine.

### KB-002: Supabase Sync Requires Manual Schema Setup *(Historical — Superseded)*
**Severity**: High (Historical)
The sync engine cannot access a new cloud project until its schema and authenticated RLS policies are installed.  
**Resolution**: Historically used `supabase_schema.sql` and `supabase_rls_policies.sql`. **Superseded in Nov 2026** by `supabase/migrations/` and the Nov 10 `9gz`–`9hr` deny-default RLS + `mbm-desktop-sync@mbm.invalid` + Q2 bridge baseline (see [[DEPLOYMENT]] and [[REMEDIATION_PLAN_2026_11]]).

### KB-003: Silent Printing Not Yet Supported
**Severity**: Low (Resolved)
Printing opens the browser print dialog.  
**Resolution**: Deferred to a future patch.

### KB-004: Database Restore Requires Page Reload
**Severity**: Low (Resolved)
Restoring from a backup forces `window.location.reload()`.  
**Resolution**: Working as intended.

### KB-005: `sync_state` Table Build Warning
**Severity**: Info (Resolved)
Prisma logs warning during static generation if dev database is not synced.  
**Resolution**: Run `npx prisma db push`.

---

## Resolved Post-Mortems

### KB-PM-001: Electron Startup Timeout (Prisma Schema Mismatch)
**Severity**: Critical (Resolved)  
**Root Cause**: Prisma schema compiled into standalone app did not match local SQLite database.  
**Resolution**: Updated `package.json` extraResources and implemented Factory Reset fallback in `desktop/main.js`.

### KB-PM-002: ZIP Extraction Pathing Issue
**Severity**: Medium (Resolved)  
**Root Cause**: `Expand-Archive` on Windows stripped top-level directory.  
**Resolution**: Used `tar -xf` to preserve directory hierarchy.

### KB-PM-003: Defensive Record Deletion (Tasks 1 & 5)
**Severity**: Critical (Resolved in v2.0.0)  
**Root Cause**: Deleting `TEST-SYNC-9999` rows or triggering RAID purge caused unhandled server crashes due to cascading FK relations (vehicle trips, inventory, ledgers) and invalid API responses.
**Resolution**: Added defensive `try/catch` wrappers around all relational cleanup hooks in `sales.ts`. Purge commands now safely reverse inventory per-item, emit granular audit logs, and return structured errors.

### KB-PM-004: UI UX Disconnects (Tasks 2, 3, 4, 7, 10)
**Severity**: Medium (Resolved in v2.0.0)  
**Root Cause**: Operators struggled with horizontal scrolling on dense tables, lacked quick-pay buttons, experienced GST-row unreadability in dark mode, and lacked accurate vehicle Extra Body capacity selection.
**Resolution**: Introduced sticky primary columns, single-click payment shortcut pills, explicit vehicle `extraBodyQty` vs `companyBodyQty` toggles, and patched dark mode `dark:bg-red-950/30` classes across the application.

### KB-PM-005: Physical Book Discontinuity & Settings Fragmentation (Tasks 6, 8, 9, 11)
**Severity**: Low (Resolved in v2.0.0)  
**Root Cause**: Settings modules were loosely organized across root routes, book/page tracking allowed silent duplicates, and DayBook logs lacked operator attribution.
**Resolution**: Consolidated routes under `/settings/*` with a unified layout. Added duplicate check warnings (with force-commit) to Book/Page fields. Injected `userName` into DayBook transaction logic for audit traceability.

### KB-PM-006: Auto-Updater 404 Error on `latest.yml` Release Asset
**Severity**: High (Resolved in v2.3.0; Draft Contract Corrected)  
**Root Cause**: In CI/CD (`.github/workflows/release.yml`), creating a draft GitHub release with `gh release create --draft` collided with `electron-builder` when `releaseType` was misconfigured. Multiple parallel asset uploads raced to create/attach releases, or `electron-builder` uploaded artifacts (`latest.yml`, installer `.exe`, `.blockmap`) to an untagged draft while an empty draft was published, causing `latest.yml` 404 errors on clients.  
**Resolution** *(Verified against `package.json:151-158`, `.github/workflows/release.yml:36-77`, and [[AUTO_UPDATE]])*: 
1. Configured `package.json:151-158` (`build.publish`) with `"releaseType": "draft"` (NOT `"release"`) so `electron-builder` attaches assets (`latest.yml`, `.exe`, `.blockmap`) into the pre-created draft release rather than attempting to publish prematurely.
2. `.github/workflows/release.yml:36-77` deletes any stale tag release, pre-creates the draft (`gh release create ${{ github.ref_name }} --draft`), runs `npm run electron:publish`, ensures `.blockmap` upload (`gh release upload ... --clobber`), verifies `latest.yml` presence (`gh release view`), and atomically finalizes with `gh release edit ${{ github.ref_name }} --draft=false`.
3. Added robust error parsing in `desktop/main.js` so updater errors fail gracefully without interrupting user operation.
