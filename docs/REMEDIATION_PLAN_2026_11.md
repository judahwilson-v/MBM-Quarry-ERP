---
type: planning
title: "MBM Quarry ERP Comprehensive Remediation & Release-Readiness Plan (November 2026)"
alias: ["Remediation Plan 2026-11"]
tags: [planning, remediation, release-readiness, security]
moc: "[[HOME]]"
last_updated: "2026-11-28"
---

# MBM Quarry ERP — Comprehensive Remediation & Release-Readiness Plan (November 2026)

> **Document Purpose**: Blueprint-grade, strictly order-wise remediation, verification, and release-readiness specification covering the full MBM Quarry ERP ecosystem (`MBM-Quarry-ERP` desktop/Next.js app, `MBM-Owner-Dashboard`, `Mbm-android-app`, Supabase `MBM1` backend, Google Drive operational artifacts, and GitHub CI/release infrastructure) as of **26 November 2026**.
>
> **Scope & Authority**: Derived strictly from verified local workspace inspections (`e:\project\MBM1`), read-only inspection of public GitHub repositories/branches and Google Drive documents, and the three provided reference documents (Doc 1: *MBM Issue Register 9 Nov 2026*, Doc 2: *MBM Technical Handover Report 13 Nov 2026*, Doc 3: *MBM Development Log* through `c881066`, plus the newly located *Full Status Report 26 Nov 2026*). Unverified or inaccessible external/unpublished items are explicitly gated under Section 3 (R4) rather than assumed.

---

## Table of Contents

- [[#1. Ecosystem Baseline & Snapshot Reconciliation (As of 26 Nov 2026)]]
- [[#2. Non-Negotiable Guardrails & Confirmed Business Facts]]
- [[#3. Inaccessible / Unverifiable External Sources (R4 Explicit Prerequisites Gate)]]
- [[#4. Unresolved Owner & Business Policy Decisions (R5 Pre-Implementation Gate)]]
- [[#5. Complete Issue, Finding, & Gap Traceability Matrix]]
- [[#6. Strictly Order-Wise Implementation Blueprint (Phases 0 – 8)]]
- [[#7. Release-Readiness Acceptance Gate Checklist]]

---

## 1. Ecosystem Baseline & Snapshot Reconciliation (As of 26 Nov 2026)

As of **26 November 2026**, the MBM Quarry ERP ecosystem spans **four divergent code snapshots** across `MBM-Quarry-ERP`, **two divergent branches** in `MBM-Owner-Dashboard`, **two divergent states** in `Mbm-android-app`, a **partially hardened but REST-unavailable** Supabase project (`MBM1`), and **publicly exposed** Google Drive folders. No remediation or installer build may begin until these snapshots are reconciled in strict order.

### 1.1 `MBM-Quarry-ERP` Four-Snapshot Divergence

| Snapshot | Location / Ref | Commit / Timestamp | Exact Verified State | Key Deltas & Broken Gates |
|---|---|---|---|---|
| **S1: Public `main` & Latest Release** | GitHub `judahwilson-v/MBM-Quarry-ERP` `main` (`v2.4.8`) | `72dbe5cff5ca1fd0cfe2830d7ac0e0c4df9839b7` (`2026-08-28T18:02:13Z`) | Public GitHub repository (`private=false`), latest non-draft GitHub Release `v2.4.8` with 4 assets (`MBM-Quarry-V2-Setup-2.4.8.exe`, `.blockmap`, `latest.yml`). | Contains `ISS-01`–`ISS-12`, `F03`–`F14`, `T21`, `local.db` + `.env.production` + 101 real vehicles + `8888`/`7711` PINs in git history & branch head, active `purgeNonGstSales`, active `purgeOldSupabaseData()`, unauthenticated `/api/test` & `/api/test-sync`. |
| **S2: Local Workspace (`e:\project\MBM1`)** | Checked out on `main` (`72dbe5c`) + uncommitted local edits | `2026-08-29` (`v2.4.9`), `2026-11-10` (docs), `2026-11-13` (`ai transfer/`) | Local `.git/refs/heads/main` = `72dbe5c`. **Zero** `repair/review-mbm-2026-11-10` commits or `006`–`008` migrations exist locally. Uncommitted edits bump `package.json` & `VERSION` to `2.4.9`, remove `WeighbridgeTicket` from `PULL_ORDER` & `DIRECT_PUSH_MODELS` in `src/lib/sync/sync-config.ts`, refresh generated artifacts, and update Nov 10 Obsidian/docs metadata. | **`cmd /c "npx vitest run"` FAILS** on `tests/sync-completeness.test.ts:30` because `WeighbridgeTicket` was removed from `PULL_ORDER` without updating the test contract. Lacks all Nov 10–16 repair-branch fixes (`ISS-01`–`09`, `ISS-12`, `F03`, `F05`, `F07`, `F08a`, `006`–`008`, `VACUUM INTO`). |
| **S3: GitHub Review Branch (`repair/review-mbm-2026-11-10`)** | GitHub `judahwilson-v/MBM-Quarry-ERP` `repair/review-mbm-2026-11-10` | `c881066545b3a7675c47fd9615baee52837946d4` (`2026-11-16T01:03:35Z`); **last code commit `61ad321`** (`2026-11-13T07:27:56Z`) | 72 commits ahead of `main`: `86931b0` (R2A base: 251 changed files, deletes `.env.production`, `prisma/local.db`, `prisma/local.db.backup`, `scripts/_scratch/*`, adds `vercel.json` deploy disable) -> `f3a9841` (restricted sync lifecycle & website projections) -> `fd7df94` (inventory UI stock refresh) -> `61ad321` (CFT sale units & mixed-unit rejection) -> **33 `docs/DEVELOPMENT_LOG.md`-only commits (`b292036`..`c881066`)**. Fixes `ISS-01`–`09`, `ISS-12`, `F03`, `F05`, `F07`, `F08a`, `/api/test-sync` `410`, `VACUUM INTO` backup (`FULL66`), and empties the 4 private seed arrays in `bootstrap.ts`. | **Packaging break**: `86931b0` deleted `prisma/local.db` and `.env.production` from git, yet `package.json:116-123` still lists both in `extraResources` (causing `scripts/validate-build.js` to abort packaging) and `desktop/main.js:249-261,412-413,504` (`c881066`) still copies/checks `standalone/prisma/local.db` (initial boot, Factory Reset, and Startup Health Check). Still lacks `verifySchemaSync` all-column gate, production first-run identity enrollment UI/action (`CONTROL_PRINCIPAL_KEY`), weighbridge guards, `party-summary.ts`, `FleetPage`, Report Print formatting, `getReportData` snapshot atomicity, `F08b`, `F09`, `F11`, `T21`, `/api/test` retirement, `second-instance` handler, async child kill, and unified CI tests. |
| **S4a / S4b: Unpublished Local Candidates** | **S4a**: `e:\project\MBM1\ai transfer\MBM_Unpublished_Local_Changes_20261113.zip` (`23,306` bytes)<br>**S4b**: Nov 16 session archives (`33,651`-byte 12-entry source ZIP + `3,734`-byte 4-entry runner ZIP) | **S4a**: 13 Nov 2026 (atop `61ad321`)<br>**S4b**: 16 Nov 2026 (atop `c881066`) | **S4a (locally verifiable)**: 4 files (`src/lib/bootstrap.ts` all-model/all-scalar-column `verifySchemaSync` + empty private arrays; `tests/request-approval/foundation.test.ts`; `tests/request-approval/request-approval.test.ts`; `tests/inventory/bootstrap.test.ts`).<br>**S4b (verified only via Nov 26 Status Report `1pdc68rh...` & `c881066` `DEVELOPMENT_LOG.md`)**: Rebuilt after Nov 16 08:34 IST file disappearance; 11 files (`7` tracked matching `101 insertions, 35 deletions` + `4` new): `bootstrap.ts`, `bootstrap.test.ts`, `foundation.test.ts`, `request-approval.test.ts`, `weighbridge.ts`, `weighbridge-forms.tsx`, `weighbridge-guards.test.ts`, `party-summary.ts`, `credits.ts`, `reports/service.ts`, `party-summary.test.ts`, plus 4-file runner (67 tests in 6 files). | **S4b is NOT pushed to GitHub and NOT in `e:\project\MBM1\ai transfer\`**. Even with S4b applied: tests run on fresh `db-push` DBs (not real `001`–`008` migration paths), `getReportData` 8-way `Promise.all` still tears (`17.50` vs `122.50`), `BEGIN IMMEDIATE` trial was rejected (`DEVLOG:502`), weighbridge allocation queue has no cap/cancel/deadline, `PartyCreditPage` is unmounted, Report Print is raw JSON, `FleetPage` is placeholder, and CI ignores the 67-test runner. |

### 1.2 `MBM-Owner-Dashboard` Divergence (`cee3e40` vs `7038ab0`)

| Branch / Target | Commit / State | Verified Behavior & Gaps |
|---|---|---|
| **Live Production (`main` on Vercel)** | `cee3e403b27f76b196c84f6b3fcd82a565f35522` (`2026-08-19T12:24:17Z`) | Deployed live at `https://mbm-owner-dashboard.vercel.app`. Serves legacy email/password `/login`, suffers `WS-01`–`WS-04` / `F13` (`party_ledgers` typo, error->0 fallback, missing pagination, client timezone/float issues, unverified phone-cookie `/customer/dashboard`). |
| **Review Branch (`repair/review-mbm-2026-11-10`)** | `7038ab082831fc0cc7169e23f4d6e9283106d963` (`2026-11-12T01:16:31Z`) | **NOT deployed** (`vercel.json` disables auto-deploy for `repair/review-mbm-2026-11-10`). Fixes `WS-01`–`WS-04` / `F13`: reads 5 `website_*` views (`security_barrier=true, security_invoker=false`), uses `Asia/Kolkata`, `BigInt` 2-decimal `moneySum`, 20×500 pagination, fail-closed `status: 'unavailable'`, canonical `day_books.business_date`, `?q=` search, closes `/customer/*`, implements username login (`JUDAH`/`VIJAI`/`AJAI` via `MBM_OWNER_LOGIN_BINDINGS` + `website_approver_principals`), scoped cookie `logout()`, `/approvals` queue (`submit_change_request_decision`), `/api/owner/session` & `/api/owner/dashboard` Bearer APIs, and embeds `docs/database/Q2-PRIVATE-NOT-EXECUTED.sql`. **Remaining minor code gaps on `7038ab0`**: (1) `src/lib/approvals/identity.ts:7-10` (`websiteMembership()`) queries `website_approver_principals` without `ownerPrincipalAllows()` binding check; (2) hardcoded `CFT` / `Tons` UI labels (`page.tsx:49`, `sales/page.tsx:52,83`, `boulder/page.tsx:48,67`); (3) unused `ERP_TABLES.partyLedger = 'party_ledger'` constant (`erp-read-contract.ts:2`, no `website_party_ledger` view); (4) JS float subtraction `monthlyDifference = revenue - recordedExpenses` (`page.tsx:23`); (5) stale root `supabase_rls_setup.sql`. |

### 1.3 `Mbm-android-app` Divergence (`8bb150d1` vs Unpublished V4)

| Variant | Location / Commit | Verified State |
|---|---|---|
| **Public GitHub (`main`)** | `judahwilson-v/Mbm-android-app` @ `8bb150d1484c23397e925decb5c7e6f76eb03f10` (`2026-06-30`) | `ANDROID-ANON`: Hardcodes `BASE_URL` and `ANON_KEY` JWT in `SupabaseClient.kt:100-109`, enables `HttpLoggingInterceptor.Level.BODY`, performs 7 direct `rest/v1/*` table GETs (now blocked by Nov 10 RLS + Data API OFF), formats INR as `Locale.US` `$`, uses device-local dates without canonical `day_books` bounds, defaults failed/missing totals to `0.0`, boots with zero login, and renders placeholder `"JW"`, `"Main Tank: 8%"`, and inert nav tabs in `MainActivity.kt`. Includes stale `repo_clone/` Next.js copy. |
| **Private Nov 10 V4 Archive** | Google Drive `CurrentWork` private archive `1-y_4Vzx5l-F1fYvQPG8fwmhSlrlIClRe` (SHA-256 `524953f0...`) | Native auth rewrite calling Owner Dashboard `/api/owner/session` and `/api/owner/dashboard` (Encrypted/Keystore tokens, backup excluded). **Unpublished** to GitHub and untested on physical target device against live deployed `7038ab0`. |

### 1.4 Supabase `MBM1` Backend & Provider State

1. **Historical Drift (`e:\project\MBM1\supabase\`)**: `docs/database/supabase_sync_fix_RUNME.sql` historically ran `DISABLE ROW LEVEL SECURITY` and `GRANT SELECT, INSERT, UPDATE, DELETE ... TO anon` on 32 tables, while `supabase/schema-contract-deviations.json` recorded live `timestamp without time zone` vs `timestamptz` and nullable `weighbridge_tickets` column drift.
2. **Nov 10 Inventory & Containment (`9gm`–`9gn`)**: Initial check (`9gm`) found 33 public tables with RLS disabled and broad `anon`/`authenticated` grants. Containment (`9gn`) turned Supabase Data API OFF (`Enable Data API = false`), causing `503 PGRST002` (`"Could not query the database for the schema cache. Retrying."`).
3. **Six Committed Provider Mutations (`9go`–`9hr`, 10 Nov 2026)**:
   - **M1 (`9gz`)**: Enabled RLS on all 33 public tables; revoked all `PUBLIC`/`anon`/`authenticated` table, `TRUNCATE`, `TRIGGER`, and RPC privileges (rollback SQL stored privately).
   - **M2 (`9hb`)**: `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public` revoked `PUBLIC`/`anon`/`authenticated` defaults (`supabase_admin` defaults inaccessible/unchanged).
   - **M3 (`9hc`–`9hd`)**: Created technical Auth user `mbm-desktop-sync@mbm.invalid` (UID `b255ddd9-244b-46b7-a34e-dcbd0d5066d9`, ordinary `authenticated`, auto-confirmed, no approver membership).
   - **M4 (`9hg`)**: Granted narrow allowlist + RLS policies to UID `b255ddd9...` on **31 tables** (29 sync-config tables + `audit_logs` + `sync_event_inbox` `SELECT`/`INSERT` only; `global_settings` restricted to safe columns without PINs and no `DELETE`; excluded `roles`, remote `sync_state`, `TRUNCATE`, `TRIGGER`).
   - **M5 (`9hk`)**: Switched `apply_outbox_event` and `apply_party_outbox_event` to `SECURITY INVOKER` gated to technical sync UID `b255ddd9...`, rejecting `global_settings` / credential fields.
   - **M6 (`9hq`–`9hr`)**: Committed Q2 bridge (`3` empty RLS tables: `website_approver_principals`, `website_change_requests`, `website_decision_intents`; `6` views: `website_approval_requests` (`security_invoker=true`) + 5 `security_barrier=true, security_invoker=false` views; `3` RPCs: `submit_change_request_decision`, `website_claim_decision`, `website_acknowledge_decision`), bringing `MBM1` to **36 public tables / 417 columns / 6 views / 5 RPCs**.
4. **Current Blocker (Verified Nov 12–13 `9jw`–`9jx` & Doc 2)**: Direct SQL (`36` tables, all RLS enabled, `0` anon grants, **`0` owner rows in `website_approver_principals`**, `0` Auth accounts for Vijai/Ajai) and Auth (`mbm-desktop-sync` HTTP 200) succeed, **but REST API still returns `503 PGRST002`** even after `NOTIFY pgrst, 'reload schema'` (Nov 12 06:48:23) because Data API toggle state on the Supabase dashboard could not be confirmed/re-enabled.

### 1.5 Google Drive Exposure & Artifacts

All 6 subfolders under `1_iqg2F2uyoyWr3lEnBy4hHl8iGnhKUnY`, Doc 1 (`1EMJB9GeneSZJNAGFn7BAkWKkohN-Gjdc`), and the newly found **26 Nov 2026 Status Report** (`1pdc68rhWdETIbBX16C_VeefLEYrxGzRbkfkEyZ0i6D0`) return **HTTP 200 publicly without authentication**. Critically, **`BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) inherits public root sharing** and exposes 10 private items (including 3 vehicle CSV/audit files and 4 daybook/gatepass JPGs).

---

## 2. Non-Negotiable Guardrails & Confirmed Business Facts

### 2.1 `GEMINI.md` Data & Schema Rules (Mandatory Invariants)

Every remediation step in Section 6 MUST comply with all six rules in `e:\project\MBM1\GEMINI.md`:
1. **Never reset databases or delete migrations.** (Existing `src/lib/migrations/definitions/001`–`008`, `supabase/migrations/*`, and production/user SQLite `quarry.db` histories are append-only.)
2. **Never recreate schemas.**
3. **Never rename Prisma models or database columns.**
4. **Never modify IDs or change relations** unless explicitly instructed and approved by the owner.
5. **Always preserve existing user data.** ("Clean start" for Palakkad dummy records must archive/delete only verified dummy rows or initialize a clean operational database via additive migrations/controlled archival — never `prisma migrate reset` or deleting migration files.)
6. **Prefer additive migrations.** Backward compatibility across existing desktop SQLite DBs and cloud Postgres is mandatory.

### 2.2 Confirmed Do-Not-Touch Behaviors

| Protected Behavior | Exact Code / Config Locations | Mandatory Preservation Constraint |
|---|---|---|
| **Book / Slip Numbering Entry Flow** | `src/app/actions/sales.ts:119-171` (`getLastBookPage`, `checkDuplicateSaleBookNumber` across `outgoingSale` and `incomingBoulder`); `src/components/modules/sales-entry-form.tsx:171-187, 290-307` | Preserve automatic `bookNumber` / `pageNumber` increment (page `1..100` rolling to `bookNumber + 1`, page `1`), cross-table (`outgoingSale` + `incomingBoulder`) lookup, and **soft** duplicate warning with operator confirmation override (supporting flexible non-sequential book/slip series). |
| **Auto-Updater & Draft-First Release Pipeline** | `desktop/main.js:66-123, 335-340`; `src/components/ui/updater-overlay.tsx`; `package.json:151-158` (`"releaseType": "draft"`); `.github/workflows/release.yml:36-77` | Preserve `electron-updater` IPC channels (`check-updates`, `download-update`, `install-update` with pre-update backup), `autoDownload = false`, `releaseType: "draft"`, draft-creation-before-publish race prevention, `.blockmap` upload, `latest.yml` assertion gate, and `--draft=false` finalization. The 4-stage `MBM-Quarry-ERP-updates` repo split changes only the publish target repository and release notes link — never the draft-first updater mechanism. |

### 2.3 Confirmed Judah Business Facts (9 Nov & 10 Nov 2026)

1. **Pending = Receivables**: Customer pending balance represents receivables owed to the quarry by buyers.
2. **Credit Sale != Cash**: A credit sale increases customer pending receivables, never cash-in-hand.
3. **Collection != Second Sale**: Recording a party collection reduces pending receivables and increases cash or bank balance; it must never be double-counted as revenue or a second sale.
4. **Cash-Bank Transfers != Income/Expense**: `CashTransfer` (`CASH_TO_BANK` / `BANK_TO_CASH`) moves liquidity between cash and bank books and is neither income nor expense.
5. **Day Book Opening Continuity**: Yesterday's closing cash/bank balance carries forward as today's opening balance, subject only to controlled, audited manual override exceptions.
6. **Worker Advances Exceeding Salary**: When worker advances exceed earned salary, the excess carries forward for manual partial recovery across future payroll cycles (never silently zeroed or auto-deducted without operator entry).
7. **Flexible Book/Slip Series**: Operators may enter manual/non-sequential book and page numbers when needed (soft warning only, not hard block).
8. **Account & Approval Split**: Desktop uses shared-PC accounts `EMP1` (normal) and `EMP2` (absence cover) without requiring email; Owners (`JUDAH`, `VIJAI`, `AJAI`) use Website/Mobile; **new sales require no owner approval**; bulk purge (`RAID Mode` / `purgeNonGstSales`) is permanently retired.

---

## 3. Inaccessible / Unverifiable External Sources (R4 Explicit Prerequisites Gate)

Per Requirement **R4**, the items below could **not** be inspected or verified from this environment and MUST be satisfied as explicit prerequisites before executing the dependent phases in Section 6:

| Gate ID | Inaccessible / Unverified Item | Why Unverifiable Here | Required Prerequisite Action & Owner | Blocks Phase(s) |
|---|---|---|---|---|
| **R4-01** | **Live Supabase Console Settings & `503 PGRST002` Root Cause** (`Enable Data API` toggle, exposed schemas, PostgREST logs, `pgrst` role config) | No Supabase Dashboard, Management API, or direct Postgres credentials exist in this environment. | **Owner/Operator**: Inspect Supabase Dashboard -> Project Settings -> Data API + PostgREST Logs to confirm whether Data API is still OFF from Nov 10 containment (`9gn`) or failing schema cache load; check `mbm-desktop-sync@mbm.invalid` and `website_approver_principals`. | **Phases 1, 5, 6, 7** |
| **R4-02** | **Live Supabase HTTP Allowed/Denied Matrix** (`anon`, `mbm-desktop-sync`, `JUDAH`/`VIJAI`/`AJAI`) | Blocked by `503 PGRST002` and absence of live JWTs/passwords. | **Operator/QA**: Execute controlled REST & RPC HTTP verification matrix once Data API is online and accounts are provisioned. | **Phases 1, 5, 6, 7** |
| **R4-03** | **Live Vercel Project Settings & Environment Variables** (`MBM_OWNER_LOGIN_BINDINGS`, `NEXT_PUBLIC_SUPABASE_*`, Production/Preview branch tracking) | Vercel Dashboard is private; public HTTP probe only sees `mbm-owner-dashboard.vercel.app` redirecting to `cee3e40` `/login`. | **Owner**: Audit/set `MBM_OWNER_LOGIN_BINDINGS` JSON (`JUDAH`, `VIJAI`, `AJAI`) and Supabase keys in Vercel before promoting `7038ab0`. | **Phases 5, 6** |
| **R4-04** | **Nov 16 Rebuilt 11-File Source ZIP (`33,651` B) & 4-File Test Runner ZIP (`3,734` B)** | Referenced in Nov 26 Drive Status Report (`1pdc68rh...`) and `c881066` `DEVELOPMENT_LOG.md`, but **not pushed to GitHub** and **not present in `e:\project\MBM1\ai transfer\`** (which contains only the older Nov 13 4-file ZIP). | **Owner/Operator**: Retrieve the Nov 16 session archives (`33,651` B + `3,734` B) or confirm exact delta reconstruction against `c881066` + Nov 13 ZIP before Phase 2/3 code edits. | **Phases 0, 2, 3, 4** |
| **R4-05** | **Nov 10 Private V4 Android Auth Source** (Drive `CurrentWork` archive `1-y_4Vzx5l-F1fYvQPG8fwmhSlrlIClRe`, SHA-256 `524953f0...`) | Private archive contents were intentionally not extracted/verified; `Mbm-android-app` public `main` (`8bb150d1`) lacks V4 auth. | **Owner/Dev**: Extract and audit V4 Android source prior to Phase 8 mobile remediation. | **Phase 8** |
| **R4-06** | **Lost Nov 10 W2 Archive (`9d3478fd...`) & Nov 16 Disappeared Local Artifacts** (test DBs, screenshots, Excel exports, standalone logs) | Permanently lost on Nov 10 (`9gj`–`9gk`) and Nov 16 08:34 IST per Doc 1 & Nov 26 Status Report. | **QA**: Re-generate fresh test DBs, visual Excel/print inspections, and screenshots during Phases 4, 6, and 7 rather than citing lost evidence. | **Phases 4, 6, 7** |
| **R4-07** | **Physical Quarry PC, Spare Windows Test PC/VM, Existing `quarry.db`, Printer & Android Device/Keystore** | Investigation environment has no access to Palakkad quarry hardware, target Windows NSIS install state, printer, or Android signing keystore. | **Owner/Operator**: Provision spare Windows PC/VM for Phase 7 NSIS QA, confirm whether ERP is currently installed on Palakkad PC, and verify Android keystore for Phase 8. | **Phases 7, 8** |
| **R4-08** | **GitHub PAT (`"MBM review branches 2026-11-10"`) Expiry/Revocation Status** | GitHub token page requires interactive owner identity verification; Nov 26 Status Report notes `"Expires today"` on Nov 17 18:08. | **Owner**: Verify/revoke expired Nov 10 PAT and issue scoped PAT (or use interactive auth) before pushing branches/releases. | **Phases 0, 4, 5, 7** |
| **R4-09** | **`BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) Raw CSVs & Public Inheritance Exposure** | CSVs (`99` unique vehicles) were deliberately not read/dumped to protect company vehicle plate privacy; folder currently returns HTTP 200 publicly via root link. | **Owner (IMMEDIATE)**: Remove public link sharing on `BusinessPrivate` (and sensitive folders) in Step P0.1, then confirm vehicle import vs manual entry in `R5-06`. | **Phases 0, 1, 7** |

---

## 4. Owner & Business Policy Decisions (R5 Pre-Implementation Gate)

Per Requirement **R5**, the following **10 owner and business-policy decisions** govern Phase 1 (`P1.1`), Phase 2 (`P2.4`, `P2.6`), Phase 3 (`P3.3`, `P3.5`, `P3.7`), and Phase 7 (`P7.2`–`P7.4`). All 10 items now have ratified owner decisions as of **28 November 2026**, with **`R5-04` (`F11` GST) pending accountant confirmation** before production use.

### Final R5 Decision Table (Updated 28 Nov 2026)

| ID | Topic | Status | Ratified Owner Decision |
|---|---|---|---|
| **`R5-01`** (`F05`) | Financial record retention & weekly/manual sales deletion | **`CONFIRMED`** | Weekly archival/cleanup removing older ordinary sales from active counter screen; **3-month** max active archive for ordinary sales; manual owner-authorized permanent deletion of eligible settled sales after 3 months; **zero automatic destructive purge**; unpaid credit-linked sales, customer credit/payments/advances, reversals, vehicle master/numbers, and audit logs strictly preserved. |
| **`R5-02`** (`F08b`) | Customer overpayments | **`CONFIRMED`** (Option B) | Allow overpayments as **explicit customer advances** (`Outstanding -> ₹0`, `Customer Advance -> excess`), never represented as negative outstanding credit. |
| **`R5-03`** (`F06`) | Sales corrections, refunds & deletions | **`CONFIRMED`** (`3a: A`, `3b: B`, `3c: A`) | `3a`: Correct original sale on original date; `3b`: Auto-record **customer refund** (outflow) vs. **customer advance** (retained credit) when edited amount < collected; `3c`: Mark approved sale deletion as **`VOID`** + accounting reversal, preserving original row & audit history. |
| **`R5-04`** (`F11`) | Tax / GST calculation engine | **`PROVISIONALLY CONFIRMED — ACCOUNTANT APPROVAL PENDING`** (Option A) | Retain simple `5%` calculation (`2.5%` CGST + `2.5%` SGST). **Pending written accountant confirmation before production use**; do not claim legal tax verification until confirmed. |
| **`R5-05`** | `TONS` and `CFT` unit rules | **`CONFIRMED`** | Keep measurement units strictly separate (`CFT` for current boulder purchases & aggregate sales; no auto `TONS`-to-`CFT` conversion). Future weighbridge mode will record `TONS` separately without estimating/converting to `CFT`. |
| **`R5-06`** | Palakkad quarry setup & clean start | **`CONFIRMED`** (`6a: A`, `6b: A`, `6c: Clean Start`) | `6a`: Keep 7 editable default materials (`6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`); `6b`: One-time authenticated CSV import for `99` unique vehicles (never bundled in code/installers, deduped); `6c`: Backup existing DBs, preserve schemas/migrations, audited cleanup of dummy transactional rows only. |
| **`R5-07`** (`F10`/`9bu`) | Employee permissions, approval scope & `MBM_SYNC_*` | **`CONFIRMED`** | Keep `EMP1`/`EMP2` routine work fast (sales, collections, routine purchases, normal expenses, viewing, adding/selecting vehicles & parties per permissions). Require owner approval for deleting/voiding sales, closed/previous-day corrections, high-value/backdated changes (owner-configurable threshold, no hardcoded ₹ amount), opening cash/bank edits, sensitive settings, backup restores, and future weighbridge ticket voids. Store `MBM_SYNC_*` via Windows DPAPI only. |
| **`R5-08`** | User accounts & credential delivery | **`CONFIRMED`** | `EMP1` (Normal operator), `EMP2` (Backup operator), `JUDAH` / `VIJAI` / `AJAI` (all 3 Owner-level access). Deliver credentials securely outside GitHub, source files, and ordinary chat. |
| **`R5-09`** (`T21`) | Quarry scope | **`CONFIRMED`** (Option A) | **Single-quarry launch (Palakkad only)**. Defer multi-quarry support to a future milestone; prevent accidental cross-site data mixing. |
| **`R5-10`** | Rollout priority & GitHub privacy split | **`CONFIRMED`** | **Stage 1**: Windows Desktop ERP + Supabase + Owner Dashboard; **Stage 2**: Android app only after Stage 1 is stable/verified. Approved 4-stage `MBM-Quarry-ERP-updates` public release-artifact split -> test on spare Windows PC/VM -> flip `MBM-Quarry-ERP` private + review Owner Dashboard/Android repo privacy & rotate tokens. |

---

### `R5-01` (`F05`): Financial Record Retention — **`CONFIRMED`** (Weekly Archival + 3-Month Sales Retention + Protected Financial Records)
- **Owner Decision (28 Nov 2026 — CONFIRMED)**:
  1. **Weekly archival/cleanup** removes older ordinary sales entries from the main active sales screen without permanently deleting financial records.
  2. **3-month active archive**: Ordinary sales records remain accessible in an archive for up to **3 months**.
  3. **Manual owner deletion after 3 months**: Only after 3 months may an owner manually authorize permanent deletion of eligible ordinary sales details, after viewing a **confirmation dialog** listing exactly which records will be affected. **No automatic destructive purge.**
  4. **Four distinct record states**: Active sales | Archived sales | Eligible records for owner-authorized deletion | Protected financial & credit records.
  5. **Strict preservation invariants**:
     - Never automatically delete financial records.
     - Preserve customer credit ledgers, payments, outstanding balances, advances, accounting reversals, vehicle master records/vehicle numbers, audit logs, and essential financial references independently of sales deletion.
     - **Unpaid credit protection**: A sale linked to unpaid customer credit must NOT be deleted in a way that breaks the customer's outstanding balance or transaction history (retain necessary sale reference & financial details until credit is settled).
- **Architectural & Schema Note (`GEMINI.md` compliant)**:
  - Requires additive archival/retention columns (e.g., `archived_at` / `purged_at`) in `009_*`/`010_*` rather than silent deletion.
  - Because `party_credit.sale_id` uses `ON DELETE CASCADE` in the baseline schema, eligible-for-deletion checks MUST block hard deletion of any `outgoing_sales` row with unsettled `party_credit` and decouple/preserve `party_ledger` / `financial_events` / vehicle number snapshots before any owner-authorized 3-month deletion executes.
- **Blocks**: Step `P3.5` (retention job / archival view / owner-authorized cleanup endpoint).

### `R5-02` (`F08b`): Customer Overpayments — **`CONFIRMED`** (Option B)
- **Owner Decision (28 Nov 2026 — CONFIRMED)**: **Option B — Allow overpayments as explicit customer advances.**
  - Example: Outstanding `₹5,000`, customer pays `₹6,000` -> Outstanding becomes `₹0`, Customer Advance becomes `₹1,000`.
  - **Strict Invariant**: Never represent a customer advance as ordinary negative outstanding credit.
- **Architectural Note**: Requires additive advance balance/event tracking in `prisma/schema.prisma`, `party-summary.ts`, `credits.ts`, and `PartyLedger` projections so `Outstanding` (`>= 0`) and `Customer Advance` (`>= 0`) remain cleanly separated.
- **Blocks**: Step `P3.3`, Step `P3.5`.

### `R5-03` (`F06`): Sales Corrections, Refunds & Deletions — **`CONFIRMED`** (`3a: A`, `3b: B`, `3c: A`)
- **Owner Decisions (28 Nov 2026 — CONFIRMED)**:
  - **Sub-decision 3a (Edit Date) — Option A**: Correct the original sale on its **original date** and recalculate the affected Day Book.
  - **Sub-decision 3b (Overpaid Edit / Refund vs. Advance) — Option B**: Automatically record the appropriate **customer refund** or **customer advance** when an edited sale amount becomes lower than the amount already collected, explicitly distinguishing **money actually refunded to the customer** (cash/bank/GPay outflow) from **money retained as a customer advance** (credit/advance balance).
  - **Sub-decision 3c (Approved `DELETE` Apply) — Option A**: Mark an approved sale deletion as **`VOID`** and record an accounting reversal, preserving the original transaction and full audit history (additive `voided_at` / `void_reason` / `void_change_request_id` columns in `009_*`).
- **Blocks**: Step `P3.5`, Step `P6.2`.

### `R5-04` (`F11`): Tax / GST Calculation Engine — **`PROVISIONALLY CONFIRMED (Accountant Approval Pending)`** (Option A)
- **Owner Decision (28 Nov 2026)**: **Option A — Keep simple `5%` GST calculation (`CGST: 2.5%`, `SGST: 2.5%`).**
- **Mandatory Gate**: **Accountant confirmation is still pending before production use.** Do not represent the GST configuration as legally verified until written accountant confirmation is obtained.
- **Blocks**: Production tax-compliance sign-off in `BUSINESS_RULES.md` (`Step P3.5`).

### `R5-05`: `TONS` and `CFT` Unit Rules — **`CONFIRMED`**
- **Owner Decision (28 Nov 2026 — CONFIRMED)**: **Keep measurement units separate.**
  - **Current operations**: Both **boulder purchases** and **aggregate sales** use **`CFT`**; **no automatic `TONS`-to-`CFT` conversion**.
  - **Future extension**: Add a **weighbridge mode** later recording weight in **`TONS`**, integrating physical weighbridge with ERP and preserving actual measured weight while keeping `CFT` and `TONS` strictly separate (never estimating or auto-converting between them). Designed as a future extension, not part of the current CFT workflow.
- **Architectural Note**: Currently `incoming_boulder` / `purchases.ts` lacks an explicit `unit` parameter and `txAdjustInventoryStock` defaults purchases to `"TONS"`. Step `P3.5` must update boulder purchase inventory calls to pass `"CFT"` explicitly (and note that `inventory_stock.material_name` being `UNIQUE` with one `unit` column will require an additive multi-unit design when the future `TONS` weighbridge extension is built).
- **Blocks**: Step `P2.4`, Step `P3.5`.

### `R5-06`: Palakkad Quarry Setup & Clean Start — **`CONFIRMED`** (`6a: A`, `6b: A`, `6c: Clean Start`)
- **Owner Decisions (28 Nov 2026 — CONFIRMED)**:
  - **6a (Default materials — Option A)**: Keep the 7 default materials (`6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`), editable via Materials Management UI.
  - **6b (Vehicles — Option A)**: One-time authenticated CSV import for the `99` unique vehicles during authorized setup; never bundle vehicle info in source code or installers; prevent duplicate vehicle registration; allow authorized future additions in-app.
  - **6c (Clean start)**: All existing records are dummy/test data. Take pre-cleanup backups of existing databases (`VACUUM INTO` + `pg_dump`), preserve all schemas and migration history (`GEMINI.md`), remove dummy transactional records via controlled, audited cleanup, and preserve required default materials and system configuration (never reset schemas or delete migrations).
- **Blocks**: Step `P2.4`, Step `P7.4`.

### `R5-07` (`F10` / `9bu`): Employee Permissions, Approval Scope & `MBM_SYNC_*` — **`CONFIRMED`**
- **Owner Decision (28 Nov 2026 — CONFIRMED)**:
  - **Routine fast operations (`EMP1`/`EMP2`, no owner wait)**: Create ordinary sales, record customer collections, record routine purchases, register normal operational expenses, view required info, and add/select vehicles & parties per configured permissions. Routine same-day corrections should not unnecessarily block operations (use audit logs + PIN verification where needed).
  - **Owner approval required**: Deleting/voiding sales, financial corrections affecting closed/previous-day accounts, high-value or backdated financial changes (using **owner-configurable thresholds** — never hardcode a fixed rupee threshold), changing opening cash/bank balances, editing sensitive global settings, restoring backups, and voiding weighbridge tickets (once weighbridge functionality exists).
  - **Credential handling**: Windows DPAPI-encrypted storage for `MBM_SYNC_*` credentials (`%APPDATA%\MBM Quarry V2\sync-credentials.enc`, `P2.6`). Never bundle credentials in installers, source code, or GitHub.
- **Architectural Note**: Requires an additive `high_value_approval_threshold` (owner-configurable) setting in `GlobalSettings`/`AppMeta` and extending `ChangeRequest` scope beyond sales edits/deletes to cover closed/previous-day corrections, high-value/backdated financial edits, opening balance changes, sensitive global settings, backup restores, and future weighbridge voids.
- **Blocks**: Step `P2.6`, Step `P3.1`, Step `P3.5`, Step `P7.4`.

### `R5-08`: User Accounts & Credential Delivery — **`CONFIRMED`**
- **Owner Decision (28 Nov 2026 — CONFIRMED)**:
  - `EMP1` — Normal quarry operator (permissions per `R5-07`)
  - `EMP2` — Backup quarry operator (permissions per `R5-07`)
  - `JUDAH`, `VIJAI`, `AJAI` — All three have Owner-level access (`P1.4` + `P7.4`)
  - Credentials delivered securely outside GitHub, source files, and ordinary chat messages.
- **Blocks**: Step `P1.4`, Step `P2.6`, Step `P3.5`, Step `P5.2`, Step `P7.4`.

### `R5-09` (`T21`): Quarry Scope — **`CONFIRMED`** (Option A)
- **Owner Decision (28 Nov 2026 — CONFIRMED)**: **Option A — Single-quarry launch (Palakkad quarry only).** Do not introduce multi-quarry complexity in initial release; keep multi-quarry support as a separate future milestone; enforce single-site handshake guard (`P3.7`) so data from different quarry locations cannot mix.
- **Blocks**: Step `P3.7`.

### `R5-10`: Rollout Priority, 4-Stage `MBM-Quarry-ERP-updates` Privacy Split & Repo Security — **`CONFIRMED`**
- **Owner Decision (28 Nov 2026 — CONFIRMED)**:
  - **Rollout priority**: **Stage 1** = Windows Desktop ERP + Supabase backend/sync + Owner Dashboard; **Stage 2** = Android application, only after Stage 1 is stable and verified.
  - **GitHub privacy**: Approved 4-stage `MBM-Quarry-ERP-updates` transition (`P7.2`–`P7.3`), subject to verification on a spare Windows PC/VM before flipping `MBM-Quarry-ERP` private. Also review privacy of `MBM-Owner-Dashboard` and `Mbm-android-app`, rotate expired/exposed GitHub tokens (`P0.2`), and never publish source, DBs, private vehicles, credentials, or PINs in `MBM-Quarry-ERP-updates`.
- **Blocks**: Step `P0.2`, Step `P7.2`, Step `P7.3`, Phase 8.

---

## 5. Complete Issue, Finding, & Gap Traceability Matrix

Legend:
- **FIXED (bounded)**: Fixed and verified in isolated tests/code on that snapshot, not yet verified on live Windows + Supabase E2E.
- **PARTIAL**: Core mechanism mitigated, specific sub-paths or policies remain open.
- **OPEN**: Defect or gap persists unaddressed on that snapshot.
- **REBUILT (unpublished)**: Rebuilt in Nov 16 session archives (`33,651` B / `3,734` B), not pushed to GitHub `c881066` and not in `ai transfer/`.
- **N/A (inherited)**: File not modified in that patch; inherits parent snapshot status.

### 5.1 Issue Register (`ISS-01` – `ISS-12`)

| ID | Issue & Affected Files | Local `72dbe5c` (+ uncomm.) | Repair `c881066` (`61ad321`) | Nov 13 ZIP (4 files) | Nov 16 11-File Candidate | Target Plan Step(s) |
|---|---|---|---|---|---|---|
| **ISS-01** | Dashboard cash disagrees with Day Book after later customer collection (`dashboard/service.ts`, `daybook/service.ts`, `payment-summary.ts`) | **OPEN** | **FIXED (bounded)** (`paymentCashBook` + `latestDayBook.closingCashBalance`) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-02** | Selected party Current Balance heading stale after write & native print closing `0`/unverified (`party-ledger-page.tsx`, `party-selection.ts`) | **OPEN** | **FIXED (bounded)** (`resolveSelectedPartyAfterRefresh`, `summaryStale` gate) | N/A | N/A | `P0.5`, `P4.2`, `P7.4` |
| **ISS-03** | Sync push: FK-held deletion returns false IDLE & cursor jumps past it (`sync-service.ts`) | **OPEN** | **FIXED (bounded)** (`recordSkippedTime`, `SAFETY_WINDOW_MS = 0`, `_lastHeldLogs`) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-04** | Sync push: deletion-marker `audit_logs` upsert fails yet push returns IDLE & advances cursor (`sync-service.ts`) | **OPEN** | **FIXED (bounded)** (failed audit upsert/ack pins push cursor) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-05** | Sync pull: failed table fetch + shared `pull_state` cursor strands earlier records (`sync-service.ts`) | **OPEN** | **FIXED (bounded)** (`errorsList.length === 0` pull cursor gate) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-06** | Worker ledger: backdated entry corrupts chronological running balances (`src/app/actions/employees.ts`) | **OPEN** | **FIXED (bounded)** (chronological offset derivation in `getEmployeeLedger`) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-07** | Sync push: local `auditLog.findMany` failure strands deletion behind healthy later records (`sync-service.ts`) | **OPEN** | **FIXED (bounded)** (`auditReadFailed` watermark pin) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-08** | Day Book shows zero for worker-expense day due to local-midnight vs UTC key mismatch (`business-date.ts`, `employees.ts`, `expenses.ts`, `fuel.ts`, `daybook/service.ts`) | **OPEN** | **FIXED (bounded)** (`business-date.ts` UTC-midnight Day Book keys + local-day bounds) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-09** | Sync UI: persistent pending count (`149` TEXT `updated_at` bootstrap rows + `3` parked outbox rows) & reconnect auto-delivery (`legacy-pending.ts`, `reconnect-delivery.ts`, `app-shell.tsx`) | **OPEN** | **FIXED (bounded)** (`findLegacyRowsAfter`, `isActiveOutboxEntity`, `deliverPendingOnPoll`) | N/A | N/A | `P0.5`, `P4.2`, `P6.2` |
| **ISS-10** | Startup/concurrency `SQLITE_BUSY` (code 5) & `P1008` during migration v1 & concurrent writes (`migrations/runner.ts`, `prisma.ts`, `weighbridge.ts`, `reports/service.ts`) | **OPEN** (`runner.ts` bare `BEGIN IMMEDIATE`, no `busy_timeout`) | **PARTIAL** (`runner.ts` `retryDatabaseBusy` + pinned `$transaction`; **`prisma.ts` still lacks `PRAGMA busy_timeout`/WAL**; `weighbridge.ts` lacks queue) | N/A | **PARTIAL** (Nov 16 `weighbridge.ts` adds **unbounded** FIFO queue; `reports/service.ts` `BEGIN IMMEDIATE` rejected `DEVLOG:502`) | `P0.5`, `P2.3`, `P3.1`, `P3.2` |
| **ISS-11** | `Expense.sourceEventId` vs `FinancialEvent.eventId` identity divergence (`expenses.ts`, `fuel.ts`, `emitter.ts`) | **OPEN** | **PARTIAL (compensated)** (Doc 1 clarified dual ID spaces; `deleteExpense` matches `[id, sourceEventId, eventIdToDelete]`, while `deleteFuelPurchase` matches only `financialEvent.eventId`; insert still writes differing UUIDs) | N/A | N/A | `P0.5`, `P3.5` |
| **ISS-12** | Expense & fuel edit server-side auth gap (`expenses.ts`, `fuel.ts`) | **OPEN** | **FIXED (bounded)** (`requireActor` + `verifyEditPassword` on `c881066` `expenses.ts:73, 78, 200, 203` & `fuel.ts:69, 76, 184, 186`) | N/A | N/A | `P0.5`, `P3.5`, `P4.2`, `P7.4` |

### 5.2 Audit Findings (`F03` – `F14`, incl. `9bu` `F-1`..`F-6, F-8`), `T21`, `WS-01`–`WS-04`, & `ANDROID-ANON`

| ID | Finding & Scope | Local `72dbe5c` (+ uncomm.) | Repair `c881066` (`61ad321`) | Nov 13 ZIP / Nov 16 Candidate | Target Plan Step(s) |
|---|---|---|---|---|---|
| **F03** | Destructive `purgeNonGstSales` (RAID Mode bulk purge) (`sales.ts`) | **OPEN** | **FIXED** (retired, returns error, deletes 0 rows) | Verified (`foundation.test.ts:397`) | `P0.5`, `P4.2` (docs in M2) |
| **F04** | Claimed immutable financial history & missing `actor` column (`schema.prisma`, `sales.ts`, `expenses.ts`, `fuel.ts`, `decision-service.ts`, `audit/service.ts`) | **OPEN** | **PARTIAL** (`ChangeRequest` appends `SALE_CORRECTED` with `supersedesEventId`; `expenses.ts`/`fuel.ts` still mutate `FinancialEvent` directly; no top-level `actor` column) | N/A | `P1.1`, `P3.5` |
| **F05** | Automatic cloud retention purge (`3d`/`30d`) & unguarded local `purgeOldAuditLogs` (`sync-service.ts`, `admin.ts`, `daybook-actions.ts`) | **OPEN** (`pushSync()` calls purge unconditionally) | **FIXED (fail-closed pause)** (`RETENTION_POLICY_REQUIRED`, gated by `requireControlActor`, local purge paused) | N/A | `P1.1` (`R5-01`), `P3.5` |
| **F06** | Edited sales vs event replay, negative balances/refunds, & `DELETE` change-request apply (`decision-service.ts`, `sales.ts`) | **OPEN** | **PARTIAL** (checks causal chain + `recordFingerprint` `008` + refuses negative balance; **approved `DELETE` refuses apply** `"not implemented"`) | `request-approval.test.ts` adds CFT + mixed-unit rollback | `P1.1` (`R5-03`), `P3.5`, `P6.2` |
| **F07** | Payment-mode accounting completeness (cash/bank/GPay expenses, supplier payments, two-sided transfers) (`payment-summary.ts`, `cash-movements.ts`, `daybook/service.ts`) | **OPEN** | **FIXED (bounded)** (models all 4 modes, collections/payments, two-sided `CashTransfer`) | N/A | `P0.5`, `P4.2`, `P6.2` |
| **F08a** | Master entity upserts (`Party`/`Vehicle`) outside `$transaction` (`sales.ts`, `purchases.ts`) | **OPEN** | **FIXED (bounded)** (wrapped inside `runTx`) | N/A | `P0.5`, `P4.2` |
| **F08b** | Over-collection guard (`PartyCollection` exceeding outstanding balance) (`credits.ts`) | **OPEN** | **OPEN** (`savePartyCollection` does not check `outstanding`) | **OPEN** on Nov 16 too | `P1.1` (`R5-02`), `P3.3`, `P3.5` |
| **F09** | Transactional outbox cutover incomplete (`5` `MIGRATED` / `24` `DEFERRED`) & in-memory `delivery-gate.ts` (`{}` defaulting all 29 models to `"legacy"`) | **OPEN** | **OPEN** (same safe pause in `"legacy"` mode) | N/A | `P3.6`, `P6.3` |
| **F10 (`9bu` `F-1..F-6, F-8`; *note: no `F-7` in Doc 1*)** | **F-1**: Missing verified actor on mutations<br>**F-2**: Unguarded `updateGlobalSettings`<br>**F-3**: Settings audit/sync leaked plaintext `adminPin`/`deletePin`<br>**F-4**: Warn-only `writeAuditEvent` & missing weighbridge/daybook/employee-ledger audits<br>**F-5**: Ungated creates everywhere except fuel<br>**F-6**: Ungated privileged ops (restore/force-push/cursor-reset/purge)<br>**F-8**: In-memory lockout (`src/app/actions/auth.ts:4,47`) + hardcoded `"8888"`/`"7711"` PINs + `api/test` unauthenticated | **ALL OPEN** | **F-1**: PARTIAL (`requireActor` on core mutations; missing on `weighbridge.ts` & `daybook_offline.ts`)<br>**F-2**: FIXED (`requirePrivilegedActor` + `verifyEditPassword`)<br>**F-3**: PARTIAL (`stripCredentialFields` strips outbound/audit; DB columns remain)<br>**F-4**: PARTIAL (`sales.ts:407-417` is fail-closed, but warn-only/swallowed catches remain in `expenses.ts`, `fuel.ts`, `purchases.ts`, `credits.ts`, `employees.ts`; no audit on `weighbridge.ts`, `daybook_offline.ts` opening balance, or `saveEmployeeLedgerEntry`)<br>**F-5**: FIXED post-enrollment<br>**F-6**: FIXED (`requireControlActor`, unsafe ops retired)<br>**F-8**: **OPEN** (in-memory `userAttempts`, `"8888"`/`"7711"` defaults, unauth `/api/test`, no production UI/action for `CONTROL_PRINCIPAL_KEY` & `EMP1`/`EMP2` enrollment) | Nov 16 adds `weighbridge.ts` session checks (`F-1`/`F-5` improved) | `P2.5`, `P2.6`, `P3.1`, `P3.5`, `P7.1`, `P7.4` |
| **F11** | Narrow hardcoded `5%` GST engine (`2.5%` CGST + `2.5%` SGST) (`src/lib/sales-engine.ts`) | **OPEN** | **OPEN** | N/A | `P1.1` (`R5-04`), `P3.5` |
| **F12** | Date-key timezone inconsistencies & `Float` money columns (`business-date.ts`, `schema.prisma`, `reports/service.ts`) | **OPEN** | **PARTIAL** (`business-date.ts` fixes new writes/queries; `schema.prisma` money remains `Float`; old rows unmigrated) | Nov 16 `party-summary.ts` casts `REAL` + JS round | `P0.5`, `P3.2`, `P3.3`, `P3.5` |
| **F13 / WS-01..WS-04** | Owner Website defects (`party_ledgers` typo, error->0 fallback, pagination/tz/BigInt/search, email login -> username login `JUDAH`/`VIJAI`/`AJAI`, `/approvals`, `/api/owner/*`, closed `/customer/*`) | **OPEN** on live `cee3e40` | **PARTIAL** across repos: fixed on `MBM-Owner-Dashboard @ 7038ab0` (**NOT deployed**), ERP `decision-bridge.ts`/`provider-adapter.ts` unwired; `7038ab0` still has `identity.ts` check gap, hardcoded `CFT`/`Tons`, unused `partyLedger`, float `monthlyDifference`, stale root SQL | N/A (separate repo) | `P1.4`, `P5.1`–`P5.3`, `P6.1`–`P6.2` |
| **F14** | Stale/contradictory repo docs (`AI_HANDOFF`, `KNOWN_BUGS`, `BUSINESS_RULES`, `DECISION_LOG`, `DATABASE_MAP`, `MODULE_INDEX`, etc.) | **OPEN** | **OPEN** (added `DEVELOPMENT_LOG.md` only; core `docs/` stale) | N/A | M2 Documentation Milestone (linked from M1) |
| **T21** | Multi-quarry / multi-tenant isolation (`quarry_id` / `tenant_id`, singleton `"default"` IDs, `apply_outbox_event` raw `id` upsert) | **OPEN** | **OPEN** | N/A | `P1.1` (`R5-09`), `P3.7` |
| **ANDROID-ANON** | `Mbm-android-app @ 8bb150d1` hardcoded `ANON_KEY`, 7 direct `rest/v1/*` GETs, `HttpLoggingInterceptor.Level.BODY`, USD `$`, device-local TZ, error->0, `"JW"` / `"Main Tank: 8%"` placeholders | **OPEN** (`8bb150d1` public) | **UNPUBLISHED** (Nov 10 private V4 source in Drive `1-y_4Vzx5l...` only) | N/A (separate repo) | `P1.1` (`R5-10`), `P8.1`–`P8.3` |

### 5.3 Structural, Infrastructure, Packaging, Reporting & CI Gaps

| Component / Area | Verified Status Across Snapshots | Target Plan Step(s) |
|---|---|---|
| **Supabase `503 PGRST002` + 6 Provider Mutations (`9gz`, `9hb`, `9hc–9hd`, `9hg`, `9hk`, `9hq–9hr`)** | Historical `supabase_sync_fix_RUNME.sql` disabled RLS on 32 tables -> `9gn` Data API OFF (`503 PGRST002`) -> `9gz`–`9hr` hardened **36 tables / 417 cols / 6 views / 5 RPCs** & created `mbm-desktop-sync@mbm.invalid` (`b255ddd9...`). **Still blocked**: REST `503 PGRST002` persists; `0` rows in `website_approver_principals`; `0` Auth accounts for Vijai/Ajai. | `P1.2`, `P1.3`, `P1.4`, `P1.5` |
| **Nov 13 4-File ZIP vs Nov 16 11-File Candidate + 4-File Runner** | Nov 13 ZIP (`ai transfer/`) has 4 files (`bootstrap.ts` all-column gate + 3 test files). Nov 16 rebuilt 11 files (`33,651` B) + 4-file runner (`3,734` B) — **unpublished & absent from `e:\project\MBM1`**. | `P0.4`, `P0.5`, `P2.4`, `P3.1`, `P3.3`, `P4.2` |
| **`src/lib/bootstrap.ts` (`verifySchemaSync` & Private Seed Arrays)** | Local `72dbe5c` hardcodes 101 vehicles / 24 parties / 15 employees / 2 suppliers + checks only `ticket_type`. `c881066` empties 4 arrays but **still checks only `ticket_type`**. Nov 13 ZIP / Nov 16 upgrades `verifySchemaSync` to **all 38 models / 382 scalar columns** (`PRAGMA table_info`). | `P0.4`, `P0.5`, `P2.4`, `P7.4` |
| **`package.json` `extraResources` & `desktop/main.js` Packaging/Lifecycle** | `86931b0` deleted `prisma/local.db` & `.env.production` from git, yet `package.json:116-123` still lists both in `extraResources` (**breaks `validate-build.js` & packaging**). On `c881066` `desktop/main.js`: lines `249-261` (`248-260` on `72dbe5c`) attempt first-boot `fs.copyFileSync(packagedDbPath, dbPath)` + `showErrorBox("Database Error", ...)`; lines `402-427` (`392-417` on `72dbe5c`) copy `local.db` in Factory Reset; lines `501-505` (`491-495` on `72dbe5c`) require `standalone/prisma/local.db` in Startup Health Check. `c881066` fixed `VACUUM INTO` backups (`FULL66`), **but** `desktop/main.js:454-457` (`444-447` on `72dbe5c`) lacks `'second-instance'` focus handler and `will-quit` (`617-624` on `c881066`; `584-591` on `72dbe5c`) uses synchronous `nextProcess.kill()` without awaiting quiescence (while error/reset `app.exit(0)` at `389, 421` on `c881066` / `379, 411` on `72dbe5c` can leave child alive). | `P2.1`, `P2.2`, `P2.6`, `P7.1` |
| **`FleetPage` Placeholder (`src/components/modules/fleet-page.tsx:1-61`)** | **OPEN everywhere** (`72dbe5c`, `c881066`, Nov 16): static card text `"Fleet Management Active"`, `activeTab` toggles CSS classes only, zero server actions/forms/tables for `MaintenanceRecord`/`MaintenanceSchedule`/`VehicleStats`. | `P3.4` |
| **`ReportPage` Raw JSON Print View (`src/components/modules/report-page.tsx:27,110-117`)** | **OPEN everywhere**: `JSON.stringify(data, null, 2)` rendered inside `<pre>` for both *Daily Closing Report* and *Party Statement*. | `P3.2` |
| **`getReportData()` 8-Way `Promise.all` Snapshot Tear (`src/lib/domain/reports/service.ts`)** | `72dbe5c` & `c881066` have `-17.50` `partyCredit - partyCollection` bug + 8-way `Promise.all`. Nov 16 `party-summary.ts` fixes summary math (`132.50`/`17.50`/`150`), **but 8-section `Promise.all` snapshot tear (`17.50` vs `122.50`) remains OPEN** (`BEGIN IMMEDIATE` trial rejected `DEVLOG:502`). | `P2.3`, `P3.2` |
| **`PartyCredit` / `listPartyCollectionSummary` / `credit-pages.tsx` / `PartyCreditPage`** | `72dbe5c` omits `totalCredit`/`collected` (`NaN` in Excel) and ignores `{ success: false }`. `c881066` adds error throw in `credit-pages.tsx`, **but `listPartyCollectionSummary()` still omits `totalCredit`/`collected`**. Nov 16 fixes via `party-summary.ts` CTE SQL. `PartyCreditPage` remains unmounted (`credit/list/page.tsx` mounts `<PartyLedgerPage />`). | `P0.4`, `P3.3` |
| **`Weighbridge` Concurrency, Clamping, Queue & Validation (`weighbridge.ts`, `schemas.ts`)** | `72dbe5c` & `c881066`: `Math.max(0, netWeight)` clamps negative net, unlocked second-weight/void race, 5-retry `createWeighbridgeTicket` without queue, no `requireActor`, `optionalNumber` turns negative to `null`. Nov 16 fixes auth/clamping/conditional update + adds **unbounded** FIFO queue (no cap/cancel/timeout). | `P0.4`, `P2.3`, `P3.1` |
| **Unauthenticated Diagnostic Routes (`/api/test/route.ts`, `/api/test-sync/route.ts`)** | `test-sync` retired (`410`) on `c881066`; **`src/app/api/test/route.ts` remains active unauthenticated `GET` calling `listVehicles()` and leaking `e.stack`**. | `P2.5` |
| **CI & Vitest Entrypoint Gaps (`vitest.config.mts`, `package.json`, `.github/workflows/ci.yml`)** | Local `npx vitest run` **currently FAILS** (`sync-completeness.test.ts:30`). `vitest.config.mts` runs only 2 files; `ci.yml` triggers only on `main` (omitting `repair/*`, `tsc --noEmit`, `lint`, `prisma validate`, `phase1..7:verify`, and 20+ isolated suites / Nov 16 67-test runner). | `P4.1`, `P4.2`, `P4.3` |
| **Google Drive `BusinessPrivate` Public Exposure & 4-Stage `MBM-Quarry-ERP-updates` Repo Split** | `BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) returns HTTP 200 publicly via root Drive link; `MBM-Quarry-ERP` is public with historical `local.db`/PINs in git history. | `P0.1`, `P0.2`, `P7.2`, `P7.3` |

---

## 6. Strictly Order-Wise Implementation Blueprint (Phases 0 – 8)

> **Execution Discipline**: Steps MUST be executed in strict numerical phase and step order (`P0.1` -> `P0.2` -> ... -> `P8.3`). Do **not** skip verification gates, do **not** bypass `R4` prerequisites, and do **not** implement policy-dependent code before `R5` sign-off in `P1.1`. All schema changes MUST be strictly additive (`GEMINI.md`).

---

### Phase 0 — Immediate Security Containment, Artifact Recovery & Branch Reconciliation

#### Step P0.1 — Restrict Google Drive `BusinessPrivate` & Audit Public Drive Inheritance
- **Dependencies / Prerequisites**: `R4-09` (Owner Google Drive administrative access).
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Google Drive root folder `1_iqg2F2uyoyWr3lEnBy4hHl8iGnhKUnY`
  - Subfolder `BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`)
  - Private archives inside `CurrentWork` (`1DI4x-wzwEacfKhPywL-8eI95qzHO1vrk`), including `1-y_4Vzx5l-F1fYvQPG8fwmhSlrlIClRe` and restore SQL `1KCLCw15...` / `1DZGE08F...`.
- **Exact Technical Specification**:
  1. In Google Drive, disable link-sharing (`Anyone with the link`) on `BusinessPrivate` (`18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`) or move `BusinessPrivate` and private `.tar.gz` / rollback `.sql` artifacts out of the publicly shared `1_iqg2F2uyoyWr3lEnBy4hHl8iGnhKUnY` root into an owner-only restricted Drive folder.
  2. Restrict `1_iqg2F2uyoyWr3lEnBy4hHl8iGnhKUnY` itself to explicit named collaborators if external read-only sharing is no longer needed.
  3. Confirm zero private vehicle CSVs (`99` unique vehicles) or daybook JPGs remain reachable anonymously.
- **Verification Gate**:
  - Execute unauthenticated HTTP GET/HEAD checks (incognito browser or `Invoke-WebRequest`) against `https://drive.google.com/drive/folders/18uU1Y8AaV-Y80VoXJcyec5O8FwaDiagq`:
  - **Expected**: Redirect to Google Sign-In (`accounts.google.com`) or HTTP `401`/`403`/`404` — NEVER HTTP `200` folder listing.
- **Rollback / Safety Contingency**: None required for tightening permissions; owner retains full Drive ownership access.

#### Step P0.2 — Audit/Rotate Expired GitHub PAT & Perform Credential Hygiene Check
- **Dependencies / Prerequisites**: `R4-08` (Owner GitHub account access — immediate PAT expiry check and rotation for repository access; `R5-10` repo privacy-split policy is ratified later in `P1.1` and gates `P7.2`, `P7.3`, and Phase 8).
- **Target Repo / Branch / Exact Files & Database Objects**:
  - GitHub Personal Access Tokens (`"MBM review branches 2026-11-10"`, created 10 Nov 2026 18:15 IST)
  - GitHub repositories: `judahwilson-v/MBM-Quarry-ERP`, `judahwilson-v/MBM-Owner-Dashboard`, `judahwilson-v/Mbm-android-app`.
- **Exact Technical Specification**:
  1. Owner signs into GitHub -> Developer Settings -> Fine-grained PATs, confirms whether `"MBM review branches 2026-11-10"` expired on 17 Nov 2026, and revokes it explicitly.
  2. Issue a new minimum-scope PAT (contents read/write only on the three MBM repos, short expiry) or use interactive `gh auth login` on the development workstation.
  3. Verify `.env`, `.env.local`, `.env.production` on the local workstation are excluded from git staging (`.gitignore`) and rotate `MBM_SYNC_PASSWORD` / any leaked Supabase service/db passwords if ever committed to public history prior to `86931b0`.
- **Verification Gate**:
  - `gh auth status` succeeds on the dev workstation; `git ls-files .env*` returns empty on `repair/review-mbm-2026-11-10`.
- **Rollback / Safety Contingency**: Revoke and reissue PAT immediately if exposure occurs.

#### Step P0.3 — Snapshot & Preserve Local `e:\project\MBM1` Uncommitted State (`v2.4.9` & Docs)
- **Dependencies / Prerequisites**: Step `P0.2`; install `git` on Windows PATH if missing (`Explorer 1` noted `git.exe` was absent on host).
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Local `e:\project\MBM1` (`main` `72dbe5c` + uncommitted `2026-08-29` `v2.4.9` edits + `2026-11-10` docs + `2026-11-13` `ai transfer/` + M1/M2 `docs/`).
- **Exact Technical Specification**:
  1. Ensure `git` is available on the dev machine (`winget install Git.Git` or equivalent).
  2. Before switching branches or resetting working tree files, create an off-workspace archive/bundle of `e:\project\MBM1` (excluding `node_modules/` and `.next/`) into `<appDataDir>/scratch/mbm-backup-2026-11-26/` AND back up `e:\project\MBM1\prisma\local.db` outside the repo if it contains test/reference data.
  3. Generate a clean patch of the local uncommitted `2026-08-29` `v2.4.9` edits (`src/lib/sync/sync-config.ts`, `package.json`, `VERSION`, `docs/CHANGELOG.md`) and preserve `e:\project\MBM1\docs\` (including `REMEDIATION_PLAN_2026_11.md` and M2 documentation updates) and `e:\project\MBM1\ai transfer\`.
- **Verification Gate**:
  - Verify off-workspace backup ZIP + `v2.4.9.patch` + `local.db` backup exist and are readable; `git diff --stat` captured verbatim.
- **Rollback / Safety Contingency**: Full local state can be restored from the off-workspace backup ZIP in under 60 seconds.

#### Step P0.4 — Recover & Verify Nov 16 11-File Candidate + 4-File Test Runner (and Cross-Check Nov 13 ZIP)
- **Dependencies / Prerequisites**: `R4-04`, Step `P0.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - External Nov 16 session archives (`33,651`-byte 12-entry source ZIP + `3,734`-byte 4-entry runner ZIP referenced in `1pdc68rh...`)
  - Local fallback reference: `e:\project\MBM1\ai transfer\MBM_Unpublished_Local_Changes_20261113.zip` (`23,306` bytes, base `61ad321`).
- **Exact Technical Specification**:
  1. Retrieve the Nov 16 11-file source ZIP (`33,651` bytes) and 4-file test runner ZIP (`3,734` bytes) from the owner/authoring session archive.
  2. Verify SHA-256 checksums and inspect all 11 files (`src/lib/bootstrap.ts`, `tests/inventory/bootstrap.test.ts`, `tests/request-approval/foundation.test.ts`, `tests/request-approval/request-approval.test.ts`, `src/app/actions/weighbridge.ts`, `src/app/weighbridge/weighbridge-forms.tsx`, `tests/inventory/weighbridge-guards.test.ts`, `src/lib/domain/ledger/party-summary.ts`, `src/app/actions/credits.ts`, `src/lib/domain/reports/service.ts`, `tests/inventory/party-summary.test.ts`).
  3. Cross-diff the Nov 16 `bootstrap.ts`, `foundation.test.ts`, `request-approval.test.ts`, and `bootstrap.test.ts` against the Nov 13 ZIP (`MBM_Unpublished_Local_Changes_20261113.zip`) to confirm the Nov 16 versions are a strict superset.
  4. **Contingency if Nov 16 archives are unrecoverable**: Use the verified 4 files from `MBM_Unpublished_Local_Changes_20261113.zip` as the mandatory floor for `bootstrap.ts` and `request-approval` tests, and cleanly re-implement the weighbridge guards and `party-summary.ts` CTE from specification in Steps `P3.1` and `P3.3`.
- **Verification Gate**:
  - All 11 files (or fallback 4 files + spec list) cataloged with exact byte sizes and SHA-256 hashes in a merge checklist; zero binary/secret files (`local.db`, `.env*`) inside recovered archives.
- **Rollback / Safety Contingency**: Do not apply any patch until `P0.3` backup is verified.

#### Step P0.5 — Reconcile Local `e:\project\MBM1` onto `repair/review-mbm-2026-11-10` (`c881066`) + Apply Verified Unpublished Deltas
- **Dependencies / Prerequisites**: Steps `P0.2`, `P0.3`, `P0.4`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Repo: `judahwilson-v/MBM-Quarry-ERP` (`e:\project\MBM1`)
  - Branch: create new working integration branch `remediation/v2.5-release-prep` from `origin/repair/review-mbm-2026-11-10` (`c881066`, code head `61ad321`).
- **Exact Technical Specification**:
  1. Fetch `origin` (`git fetch origin --prune`) and verify `origin/repair/review-mbm-2026-11-10` resolves to `c881066545b3a7675c47fd9615baee52837946d4`.
  2. Create branch `remediation/v2.5-release-prep` from `origin/repair/review-mbm-2026-11-10` (preserving `main` `72dbe5c` and `repair/review-mbm-2026-11-10` `c881066` untouched until verified).
  3. Apply the verified Nov 16 11-file candidate (or Nov 13 4-file ZIP if Nov 16 ZIP is unavailable).
  4. Inspect the `2026-08-29` `v2.4.9` `WeighbridgeTicket` sync exclusion in `src/lib/sync/sync-config.ts` (`PULL_ORDER` / `DIRECT_PUSH_MODELS`): carry forward **only intentional code and docs deltas** from `v2.4.9`, **explicitly discarding stale `72dbe5c`-derived generated artifacts** (`bootstrap-ddl.json`, `schema_pg.prisma`, `supabase_schema.sql`, `sync-map.json`), and confirm whether `c881066` already keeps or restores `WeighbridgeTicket` sync behavior; align `sync-config.ts` and `tests/sync-completeness.test.ts` cleanly (addressed in `P4.1`).
  5. Restore `e:\project\MBM1\docs\` updates (including `REMEDIATION_PLAN_2026_11.md` and M2 documentation files) onto the integration branch while **explicitly preserving `c881066`'s `docs/DEVELOPMENT_LOG.md`** (absent locally in `e:\project\MBM1\docs/` — never overwrite or drop it during docs reconciliation).
  6. Run `npm ci && npm run prebuild && npx prisma generate` immediately from `c881066`'s `prisma/schema.prisma` so generated DDL/sync artifacts reflect `006`–`008` (never `prisma migrate reset` or `prisma db push --force-reset`).
- **Verification Gate**:
  - `git rev-parse HEAD` shows new integration branch descending from `c881066`.
  - Verify existence of `src/lib/migrations/definitions/006_worker_identity.ts`, `007_change_requests.ts`, `008_change_request_fingerprint.ts`, `src/lib/domain/change-requests/decision-service.ts`, and `src/lib/identity/service.ts`.
  - Run `cmd /c "npx tsc --noEmit"` -> exits `0`.
- **Rollback / Safety Contingency**: `git checkout main` + restore from `P0.3` backup leaves original workspace intact.

---

### Phase 1 — R5 Policy Sign-Off, Supabase `503 PGRST002` Resolution & Cloud Owner Provisioning

#### Step P1.1 — Ratify & Record All 10 Pre-Implementation R5 Owner Policy Decisions
- **Dependencies / Prerequisites**: `R4-09` (P0.1), Owner review of Section 4 (`R5-01`..`R5-10`).
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\docs\decisions\DECISION_LOG.md` & `REMEDIATION_PLAN_2026_11.md` (decision record sign-off).
- **Exact Technical Specification**:
  1. Conduct formal decision review with Judah (and accountant for `R5-04`) covering `R5-01` through `R5-10`.
  2. Record chosen Option (`A`/`B`/custom) and effective date for every item (`F05` retention, `F08b` over-collection, `F06` edit date / refund / `DELETE` apply, `F11` GST, `TONS`/`CFT` unit rules, 7 default seed materials + Palakkad clean-start data scope, `F10` approval scope & `MBM_SYNC_*` delivery, `EMP1`/`EMP2`/`JUDAH`/`VIJAI`/`AJAI` account creation, `T21` single-quarry launch confirmation, Owner Dashboard vs Android rollout priority + 4-stage `MBM-Quarry-ERP-updates` repo split).
- **Verification Gate**:
  - Written/signed confirmation of all 10 `R5-*` items before Phase 2.6 or Phase 3.5 code edits begin.
- **Rollback / Safety Contingency**: Any unratified `R5-*` item keeps its corresponding feature strictly fail-closed (`RETENTION_POLICY_REQUIRED`, refuse over-collection, refuse `DELETE` apply, single-quarry only).

#### Step P1.2 — Inspect Live Supabase Console & Resolve `503 PGRST002`
- **Dependencies / Prerequisites**: `R4-01` (Owner Supabase Dashboard access), Step `P1.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Supabase Project `slgkzhchczgvfhryejqu` (`MBM1`): Project Settings -> Data API, PostgREST Logs, Postgres `pgrst` authenticator role & exposed schemas (`public`).
- **Exact Technical Specification**:
  1. Owner opens Supabase Dashboard -> **Project Settings -> Data API** for `MBM1` (`slgkzhchczgvfhryejqu`) and inspects **Enable Data API** toggle (turned OFF during Nov 10 containment `9gn`).
  2. Inspect **Logs -> PostgREST / API** around `2026-11-12 06:48:23` and current timestamp to confirm whether `503 PGRST002` is solely `Enable Data API = false` or a PostgREST schema-cache permission error on `authenticator`/`anon`/`authenticated` roles after `9gz`/`9hb`.
  3. **BEFORE** toggling Data API back ON, verify in SQL Editor (read-only) that all 36 `public` tables have `relrowsecurity = true` (`rowsecurity = true`) and `anon` has **0** table/view/RPC grants (confirming `9gz`–`9hr` are intact so re-enabling Data API never re-exposes tables).
  4. Re-enable **Data API** (`Exposed schemas: public` only), run `NOTIFY pgrst, 'reload schema';`, and wait 15–30 seconds for PostgREST schema cache reload.
- **Verification Gate**:
  - `GET https://slgkzhchczgvfhryejqu.supabase.co/rest/v1/` (with `apikey: <ANON_KEY>`) no longer returns `503 PGRST002` (returns OpenAPI schema or `401`/`403` depending on `anon` schema visibility, NOT `PGRST002`).
  - `GET https://slgkzhchczgvfhryejqu.supabase.co/rest/v1/outgoing_sales?select=id&limit=1` with `anon` key returns HTTP `401` / `403` (permission denied, NOT `200 []` and NOT `503 PGRST002`).
- **Rollback / Safety Contingency**: If `anon` returns `200` on any table, **immediately** set `Enable Data API = false` again and re-run `9gz` revoke script before re-testing.

#### Step P1.3 — Verify Six Committed Provider Mutations (`9gz`–`9hr`) & Reconcile `Q2-PRIVATE-NOT-EXECUTED.sql`
- **Dependencies / Prerequisites**: Step `P1.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Live Supabase `MBM1` Postgres `public` schema (`36` tables, `6` views, `5` RPCs)
  - Reference SQL: `MBM-Owner-Dashboard @ 7038ab0: docs/database/Q2-PRIVATE-NOT-EXECUTED.sql`
  - Repo migrations: `e:\project\MBM1\supabase\migrations\*`.
- **Exact Technical Specification**:
  1. Run read-only SQL catalog checks against `pg_tables`, `pg_views`, `pg_proc`, `information_schema.role_table_grants`, and `pg_policies` in `MBM1`:
     - Confirm all **36** tables have `rowsecurity = true` and `0` grants to `anon` / `PUBLIC`.
     - Confirm `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) policies allow only the 31 allowed tables (excluding `roles`, `sync_state`, and `global_settings.admin_pin`/`delete_pin`).
     - Confirm `apply_outbox_event`, `apply_party_outbox_event`, `submit_change_request_decision`, `website_claim_decision`, and `website_acknowledge_decision` have exact `SECURITY INVOKER` / `SECURITY DEFINER` and `EXECUTE` grants matching `9hk`/`9hr` and `Q2-PRIVATE-NOT-EXECUTED.sql`.
  2. Verify `supabase/schema-contract-deviations.json` drift items (`timestamp without time zone` vs `timestamptz`, nullable `weighbridge_tickets` columns) and ensure any missing DDL deltas are captured as an **additive** SQL migration in `supabase/migrations/` (never recreating schemas).
- **Verification Gate**:
  - Catalog query outputs: `36` tables, `417` columns (or additive additions only), `36/36` RLS enabled, `0` anon privileges, `6` views (`5` `website_*` read views with `security_barrier=true` + `website_approval_requests` with `security_invoker=true`), `5` RPCs.
- **Rollback / Safety Contingency**: Keep private rollback SQL (`1DZGE08F...`) off-repo; apply only additive fixes via `CREATE OR REPLACE VIEW` / `GRANT`/`REVOKE`.

#### Step P1.4 — Provision Owner Auth Accounts (`JUDAH`, `VIJAI`, `AJAI`) & `website_approver_principals`
- **Dependencies / Prerequisites**: `R5-08`, Step `P1.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Supabase Auth (`auth.users`) for `judahvijai@gmail.com`, `vijaiwilson@gmail.com`, `ajaiwilson@gmail.com`
  - Supabase `public.website_approver_principals` table.
- **Exact Technical Specification**:
  1. Verify existing `JUDAH` Auth UID (`judahvijai@gmail.com`) in Supabase Auth; create Auth accounts (auto-confirmed email, strong temporary passwords delivered out-of-band with forced password reset) for `VIJAI` (`vijaiwilson@gmail.com`) and `AJAI` (`ajaiwilson@gmail.com`).
  2. Insert or upsert **3 active rows** into `public.website_approver_principals` using the exact Q2 schema (`docs/database/Q2-PRIVATE-NOT-EXECUTED.sql:2-7` and `src/lib/approvals/identity.ts:7-10`): `(supabase_user_id, principal_id, display_name, active)` where `supabase_user_id` references `auth.users(id)`, `principal_id` = `'JUDAH'` / `'VIJAI'` / `'AJAI'`, `display_name` = `'Judah'` / `'Vijai Wilson'` / `'Ajai Wilson'`, and `active = true`.
  3. Record the exact JSON array `[{"username":"JUDAH","email":"judahvijai@gmail.com","authUserId":"<uid>"}, ...]` securely in owner password manager for Step `P5.2` (`MBM_OWNER_LOGIN_BINDINGS`) and Step `P7.4` (`website_approver_user:<uid>` local desktop mapping) — never commit to git or Drive.
- **Verification Gate**:
  - `SELECT principal_id, display_name, supabase_user_id, active FROM public.website_approver_principals ORDER BY principal_id;` returns 3 active rows whose `supabase_user_id` values match `auth.users.id`.
  - Password sign-in (`POST /auth/v1/token?grant_type=password`) succeeds (`200`) for all 3 owner accounts.
- **Rollback / Safety Contingency**: Set `active = false` on any compromised owner row in `website_approver_principals` to revoke portal access immediately without deleting data.

#### Step P1.5 — Execute Controlled Live Supabase HTTP Allowed/Denied Matrix
- **Dependencies / Prerequisites**: `R4-02`, Steps `P1.2`, `P1.3`, `P1.4`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Live Supabase REST (`/rest/v1/*`) and RPC (`/rest/v1/rpc/*`) endpoints on `slgkzhchczgvfhryejqu.supabase.co`.
- **Exact Technical Specification**:
  Execute a non-destructive read/probe HTTP matrix across 3 identities:
  1. **`anon` (unauthenticated)**:
     - `GET` all 36 tables & 6 views -> MUST return `401`/`403` (0 rows).
     - `POST /rpc/apply_outbox_event`, `/rpc/submit_change_request_decision`, `/rpc/website_claim_decision` -> MUST return `401`/`403`.
  2. **`mbm-desktop-sync@mbm.invalid` (`b255ddd9...`)**:
     - `GET` on the 31 allowed sync tables -> MUST return `200`.
     - `GET` on `roles`, `sync_state`, `website_approver_principals`, and `global_settings?select=admin_pin,delete_pin` -> MUST return `401`/`403`.
     - `POST /rpc/submit_change_request_decision` (owner-only) -> MUST fail closed (`403` / exception).
     - `POST /rpc/website_claim_decision` / `website_acknowledge_decision` -> MUST be callable only per `9hr` contract.
  3. **Owner JWT (`JUDAH` / `VIJAI` / `AJAI`)**:
     - `GET` on 5 `website_*` read views + `website_approval_requests` + `website_approver_principals` (own row) -> MUST return `200`.
     - `GET`/`INSERT`/`UPDATE`/`DELETE` on base tables (`outgoing_sales`, `global_settings`, `audit_logs`, `sync_event_inbox`) -> MUST return `401`/`403`.
     - `POST /rpc/apply_outbox_event` -> MUST return `403` (restricted to `b255ddd9...`).
- **Verification Gate**:
  - 100% pass across all Allowed (`200`) and Denied (`401`/`403`) test cases, saved as a sanitized pass/fail matrix log (with tokens redacted).
- **Rollback / Safety Contingency**: Fix any overly permissive `GRANT` or RLS policy immediately and disable Data API if any `anon` leak is detected.

> **Scope Note (Desktop Identity Enrollment & Clean-Start Commissioning)**: Desktop `EMP1`/`EMP2` DB enrollment, `CONTROL_PRINCIPAL_KEY` binding, and Palakkad clean-start data truncation/99-vehicle import are intentionally **not** executed in Phase 1 (because `c881066` `src/lib/identity/service.ts:32-39` and `src/app/actions/users.ts:37-42` have no production enrollment UI/action yet, and `P6.2` E2E QA runs before final quarry commissioning). The production-safe First-Run Owner-Authorized Enrollment & Credential Bootstrap code is built in Steps `P2.6` and `P3.5`, verified on a clean VM in `P7.1`, and executed on the Palakkad quarry PC in Step `P7.4`.

---

### Phase 2 — Desktop Packaging Break Fix, Startup Quiescence, Bootstrap Gate & Diagnostic Route Retirement

#### Step P2.1 — Fix `package.json` `extraResources` & `scripts/validate-build.js` (`local.db` & `.env.production` Break)
- **Dependencies / Prerequisites**: Step `P0.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\package.json` (lines `103-124`, `151-158`)
  - `e:\project\MBM1\scripts\validate-build.js` (lines `1-61`)
  - `e:\project\MBM1\scripts\after-pack.js`.
- **Exact Technical Specification**:
  1. Remove `{ "from": "prisma/local.db", "to": "standalone/prisma/local.db" }` (`package.json:117-119`) and `{ "from": ".env.production", "to": "env/production.env" }` (`package.json:121-123`) from `build.extraResources` so installers NEVER ship pre-populated databases or credential `.env` files.
  2. Ensure `prisma/schema.prisma` and `src/lib/migrations/` (which are compiled into `.next/standalone`) are present so a packaged fresh install boots an empty `%APPDATA%\MBM Quarry V2\quarry.db` cleanly via `initializeDatabase(prisma)` (`001`–`008` migrations + `defaultMaterials` per `R5-06`).
  3. Update `scripts/validate-build.js` to explicitly **fail the build** if `prisma/local.db` or `.env.production` appears in `extraResources` or inside `release-v2/win-unpacked/resources/`, while keeping validation of `.next/standalone`, `public`, `.next/static`, `desktop/main.js`, `desktop/preload.js`, and `VERSION`.
  4. **Preserve Do-Not-Touch Auto-Updater**: Keep `package.json:151-158` (`"releaseType": "draft"`) and `.github/workflows/release.yml` intact (repo rename handled separately in Phase 7 Stage 2).
- **Verification Gate**:
  - `npm run build && node scripts/validate-build.js` succeeds with `0` errors even when `prisma/local.db` and `.env.production` do not exist in the workspace.
  - `Select-String` / check confirms zero references to `local.db` or `.env.production` in `package.json` `extraResources`.
- **Rollback / Safety Contingency**: Revert `package.json` / `validate-build.js` commit on integration branch if standalone path resolution needs adjustment.

#### Step P2.2 — Harden `desktop/main.js` Initial-Boot DB Setup, Startup Health Check, Factory Reset, `'second-instance'` & Async Child Quiescence
- **Dependencies / Prerequisites**: Step `P2.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\desktop\main.js` (exact `c881066` lines: `15-35`, `66-123`, `126-156`, `249-261`, `335-340`, `355-430`, `454-457`, `498-520`, `617-624`; corresponding `72dbe5c` lines: `15-35`, `66-123`, `126-150`, `248-260`, `335-340`, `355-420`, `444-447`, `491-495`, `584-591`)
  - Note: confirm root `main.js` is unused (`package.json:86` = `"desktop/main.js"`) and document or retire root `main.js` to prevent confusion.
- **Exact Technical Specification** *(all `desktop/main.js` line citations below reference the `c881066` base checked out in `P0.5`)*:
  1. **Initial-Boot Database Initialization (`desktop/main.js:249-261` on `c881066`, `248-260` on `72dbe5c`)**: Remove `const packagedDbPath = path.join(process.resourcesPath, "standalone", "prisma", "local.db")` and the `if (!fs.existsSync(dbPath)) { ... fs.copyFileSync(packagedDbPath, dbPath); ... dialog.showErrorBox("Database Error", "Failed to initialize local database."); }` block. Replace it with ensuring `userDataPath` exists (`fs.mkdirSync(userDataPath, { recursive: true })`) and passing `DATABASE_URL` (`file:${dbUrlFormatted}`) to `nextProcess` so a clean Windows install creates and initializes a fresh SQLite DB via `initializeDatabase()` (`prisma` / `001`–`008`/`009` migrations + `defaultMaterials`) without popping a `"Database Error"` modal when `local.db` is absent from `extraResources`.
  2. **Startup Health Check (`desktop/main.js:501-505` on `c881066`, `491-495` on `72dbe5c`)**: Remove `path.join(process.resourcesPath, "standalone", "prisma", "local.db")` from `criticalFiles`! Replace with checking `preload.js`, `standalone/server.js`, and writable `%APPDATA%\userData` + Prisma `.node` engine presence under `standalone/node_modules/.prisma/client`.
  3. **Factory Reset (`desktop/main.js:402-427` on `c881066`, `392-417` on `72dbe5c`)**: Remove `fs.copyFileSync(packagedDbPath, dbPath)` from nonexistent `standalone/prisma/local.db`. Because `Factory Reset` runs inside startup error recovery when `nextProcess` may have failed or stopped:
     - First run `await stopNextProcess()` so no child server holds locks on `quarry.db`.
     - Gate the destructive wipe behind a **two-step native `dialog.showMessageBoxSync` confirmation** before touching any file.
     - Attempt `performDatabaseBackup('pre-factory-reset')` (`VACUUM INTO` via `/api/database/backup-snapshot` from `FULL66`); **if `/api/database/backup-snapshot` is unreachable** (dead/stopped `nextProcess`), **atomically copy `quarry.db`, `quarry.db-wal`, and `quarry.db-shm`** (whichever exist) into a timestamped folder inside `Documents\MBM-Backups` (e.g., `Documents\MBM-Backups\pre-factory-reset-<timestamp>\`) before unlinking.
     - Unlink `quarry.db`, `quarry.db-wal`, and `quarry.db-shm`, then relaunch Next.js cleanly so `initializeDatabase()` creates a fresh schema-migrated `quarry.db` via `001`–`008`/`009` (never copying a stale `local.db`).
  4. **Production Env Loading (`desktop/main.js:15-35`)**: Replace bundled `resources/env/production.env` reliance with non-secret build-time public Supabase URL/anon config + Step `P2.6` DPAPI/user-scoped runtime credential loader.
  5. **Single-Instance Focus (`desktop/main.js:454-457` on `c881066`, `444-447` on `72dbe5c`)**: Register `app.on("second-instance", () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); } else if (splashWindow && !splashWindow.isDestroyed()) { splashWindow.focus(); } });` (matching root `main.js:101-106`).
  6. **Graceful Child-Process Quiescence (`desktop/main.js:126-156, 389, 421, 617-624` on `c881066`; `126-150, 379, 411, 584-591` on `72dbe5c`)**:
     - Track `isQuitting` flag and implement `async function stopNextProcess(timeoutMs = 5000)` that sends `SIGTERM` (and on Windows falls back to `taskkill /pid <pid> /T /F` if still alive after `timeoutMs`), awaiting child `'exit'`/`'close'` before resolving.
     - Replace synchronous `app.on("will-quit", ... nextProcess.kill())` (`lines 617-624`) with `app.on("before-quit", ...)` / `will-quit` `e.preventDefault()` pattern that awaits `stopNextProcess()`, AND call `await stopNextProcess()` on `waitForServer` timeout (`line 132`) and before `app.relaunch(); app.exit(0)` (`lines 389, 421`) so orphaned `node.exe` Next.js processes never hold `quarry.db` locks across restarts/updates!
  7. **Preserve Auto-Updater IPC & Hooks (`desktop/main.js:66-123, 335-340`)**: Keep `check-updates`, `download-update`, `install-update` (with `VACUUM INTO` `performDatabaseBackup` from `FULL66`), `autoDownload = false`, `autoInstallOnAppQuit = true` untouched in behavior.
- **Verification Gate**:
  - Packaged Windows smoke test (`Step P7.1` pre-check or `electron` unpack):
    1. Launches cleanly with empty `%APPDATA%` (zero `standalone/prisma/local.db` present).
    2. Launching second instance focuses existing window instead of silently dying or spawning a duplicate server.
    3. Closing window terminates `nextProcess` child PID cleanly (0 lingering `node.exe` / `MBM Quarry V2.exe` processes holding `quarry.db` locks).
    4. Auto-updater IPC handlers remain registered and `install-update` invokes `VACUUM INTO` backup first.
- **Rollback / Safety Contingency**: Revert `desktop/main.js` changes on branch; backup handler continues using `FULL66` `VACUUM INTO`.

#### Step P2.3 — Harden `src/lib/prisma.ts` SQLite `PRAGMA busy_timeout` / WAL Mode & Align `migrations/runner.ts` (`ISS-10`)
- **Dependencies / Prerequisites**: Step `P0.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\prisma.ts` (lines `22-57` on `c881066`)
  - `e:\project\MBM1\src\lib\migrations\runner.ts` (lines `65-115`).
- **Exact Technical Specification**:
  1. In `src/lib/prisma.ts`: inside `ensureDatabase()` (before `initializeDatabase(getPrisma())`), execute idempotent SQLite connection pragmas:
     - **MUST use `await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;")`** (NEVER `$executeRawUnsafe` because `PRAGMA journal_mode` returns a result row in SQLite and throws under Prisma `$executeRawUnsafe`!).
     - Execute `await prisma.$executeRawUnsafe("PRAGMA synchronous = NORMAL;")`, `await prisma.$executeRawUnsafe("PRAGMA busy_timeout = 5000;")` (or `$queryRawUnsafe("PRAGMA busy_timeout = 5000;")`), and `await prisma.$executeRawUnsafe("PRAGMA foreign_keys = ON;")`.
  2. Enforce `?connection_limit=1` in `resolveDatabaseUrl()` (`src/lib/prisma.ts:22-28`) when `file:` is used so all queries share the single SQLite connection where `PRAGMA busy_timeout = 5000` and `WAL` apply consistently (avoiding cross-pool `SQLITE_BUSY` during migrations and concurrent writes), AND update `getDatabaseFilePath()` (`src/lib/prisma.ts:32-35`) to strip query parameters (`dbUrl.replace(/^file:/, "").split("?")[0]`) so `recoverInterruptedRestore()` operates on the exact filesystem path. (**Critical re-entrancy rule for Step `P3.2`**: because `connection_limit=1` allows only one active connection, any helper called inside `prisma.$transaction(async (tx) => ...)` MUST use `tx` exclusively and NEVER call `getDb()` or `getPrisma()`!)
  3. Confirm `runner.ts` retains `retryDatabaseBusy()` (exponential backoff on SQLite error code `5` / `SQLITE_BUSY` / `database is locked`) and pinned `prisma.$transaction(..., { maxWait: 10000, timeout: 20000 })`.
- **Verification Gate**:
  - Run `ISS-10` migration & concurrency stress test (`tests/m2-resilience-verification.test.ts` and new concurrent startup test against two overlapping `ensureDatabase()` / write calls): `0` `SQLITE_BUSY` / `P1008` failures.
  - Inspect `PRAGMA journal_mode;` -> `"wal"`, `PRAGMA busy_timeout;` -> `5000`.
- **Rollback / Safety Contingency**: Remove `?connection_limit=1` if any caller depends on parallel read connections, while retaining `PRAGMA journal_mode = WAL` and `PRAGMA busy_timeout = 5000` on startup.

#### Step P2.4 — Upgrade `src/lib/bootstrap.ts` All-Column Gate & Clean-Start Materials (`Nov 13 ZIP` / `Nov 16`)
- **Dependencies / Prerequisites**: Steps `P0.4`, `P0.5`, `P1.1` (`R5-06`), `P2.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\bootstrap.ts`
  - `e:\project\MBM1\tests\inventory\bootstrap.test.ts`.
- **Exact Technical Specification**:
  1. Ensure `src/lib/bootstrap.ts` incorporates the Nov 13 ZIP / Nov 16 `verifySchemaSync(prisma)` upgrade: iterate over every `Prisma.dmmf.datamodel.models`, verify table existence via `sqlite_master`, and verify **every scalar non-relation column** (`field.kind === "scalar" || field.kind === "enum"`, mapped via `field.dbName || field.name`) via `PRAGMA table_info("<tableName>")` — catching any missing/renamed column across all 38+ models (`382+` columns) instead of only `weighbridge_tickets.ticket_type`.
  2. Confirm `defaultParties = []`, `defaultVehicles = []`, `defaultEmployees = []`, `defaultSuppliers = []` remain empty (zero private quarry data in code).
  3. Apply `R5-06` Sub-decision 6a: retain the 7 `defaultMaterials` (`6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`) if Option A is chosen, or empty `defaultMaterials` if Option B is chosen.
- **Verification Gate**:
  - Run `tests/inventory/bootstrap.test.ts`: passes `100%` (including negative test throwing on renamed `outgoing_sales.party_name` and `inventory_stock.unit`, plus verifying all `001`–`008` migrations apply cleanly on a brand-new empty SQLite DB without `prisma db push`).
- **Rollback / Safety Contingency**: None needed; `verifySchemaSync` is read-only and additive.

#### Step P2.5 — Retire Unauthenticated `src/app/api/test/route.ts` & Verify `/api/test-sync/route.ts` `410`
- **Dependencies / Prerequisites**: Step `P0.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\app\api\test\route.ts` (currently unauthenticated `GET` calling `listVehicles()` and returning `e.stack` on error)
  - `e:\project\MBM1\src\app\api\test-sync\route.ts` (verify `410 Gone` from `f3a9841` is intact).
- **Exact Technical Specification**:
  1. Replace `src/app/api/test/route.ts` `GET` handler with an explicit retirement response: HTTP `410` JSON `{ error: "This diagnostic endpoint has been retired." }` (removing `listVehicles()` import and removing `e.stack` disclosure).
  2. Confirm `src/app/api/test-sync/route.ts` returns HTTP `410` (`'This legacy mutation diagnostic is disabled.'`) and performs zero database or Supabase calls.
- **Verification Gate**:
  - Static check (`grep`/AST) confirms zero references to `listVehicles` or `e.stack` in `src/app/api/test/route.ts`.
  - Integration HTTP/handler test invokes `GET /api/test` and `GET/POST /api/test-sync` -> both return HTTP `410`.
- **Rollback / Safety Contingency**: Route is non-production diagnostic only.

#### Step P2.6 — Implement Secure Windows Runtime `MBM_SYNC_*` Credential Storage & First-Run Bootstrap Gate
- **Dependencies / Prerequisites**: `R5-07`, `R5-08`, Steps `P1.1`, `P2.1`, `P2.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\desktop\main.js` & `desktop/preload.js` (Electron `safeStorage` IPC bridge + first-run bootstrap token generation)
  - `e:\project\MBM1\src\lib\supabase\client-sync.ts`
  - `e:\project\MBM1\src\lib\identity\control.ts` (`lines 16-30`)
  - `e:\project\MBM1\src\app\actions\admin.ts` / Sync Settings & First-Run Setup UI.
- **Exact Technical Specification**:
  1. Because `.env.production` is removed from `extraResources` (`Step P2.1`), `MBM_SYNC_USERNAME` (`mbm-desktop-sync@mbm.invalid`), `MBM_SYNC_PASSWORD`, and `MBM_SYNC_USER_ID` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) MUST be provisioned on the quarry PC at runtime without appearing in source code or installer archives.
  2. Implement a secure Windows DPAPI-backed credential store using Electron's `safeStorage.encryptString()` / `decryptString()` saved to `%APPDATA%\MBM Quarry V2\sync-credentials.enc` (with `process.env.MBM_SYNC_*` passed to the spawned `nextProcess` on startup in `desktop/main.js`, plus an Admin/Control-Principal setup form allowing credential entry/rotation without reinstalling).
  3. **Avoid the `requireControlActor` Chicken-and-Egg Deadlock on Uninitialized DBs**: On a clean install (`NODE_ENV=production`), `isEnrollmentComplete()` is `false` and `isIdentitySetupCompatibilityMode()` returns `false` (`src/lib/identity/service.ts:35-38`), so `requireControlActor()` (`src/lib/identity/control.ts:24-29`) throws before any user or `CONTROL_PRINCIPAL_KEY` exists. Therefore, saving initial `MBM_SYNC_*` credentials into DPAPI `sync-credentials.enc` MUST support **either**:
     - **(a) First-Run Setup Bootstrap Mode** (only while `isEnrollmentComplete() === false` AND `sync-credentials.enc` does not yet exist): authorized by a one-time **first-run owner/installer bootstrap token** (generated per-install by Electron main process / commissioning sheet, never hardcoded in source, passed alongside Step `P3.5` initial identity enrollment); **or**
     - **(b) Post-Enrollment Runtime Mode** (once `worker_enrollment_completed = "true"`): strictly gated by `requireControlActor(sessionToken)` (`CONTROL_PRINCIPAL_KEY` session), permanently disabling bootstrap-token access.
  4. Update `src/lib/supabase/client-sync.ts` to read `process.env.MBM_SYNC_*` (or reloadable in-memory credentials populated by `desktop/main.js` / control-gated action) and fail closed with `"Cloud sync credentials not provisioned on this workstation"` when absent, rather than crashing offline ERP boot.
- **Verification Gate**:
  - Fresh packaged app boots offline in `NODE_ENV=production` with zero `sync-credentials.enc` and uninitialized `AppUser` -> local ERP boots cleanly and cloud sync reports `Not provisioned`.
  - Provisioning `MBM_SYNC_*` via First-Run Setup Bootstrap succeeds without hitting `requireControlActor` deadlock; subsequent unauthenticated/non-control attempts to overwrite `sync-credentials.enc` once enrolled fail closed (`401`/`Error`).
  - After restart/reload, `mbm-desktop-sync@mbm.invalid` authenticates (`200`) and raw `sync-credentials.enc` on disk is DPAPI-encrypted (unreadable plaintext).
- **Rollback / Safety Contingency**: Fallback to per-user Windows environment variables (`[Environment]::SetEnvironmentVariable(..., "User")`) set during Step `P7.4` if `safeStorage` requires fallback.

---

### Phase 3 — Core ERP Domain, Concurrency, UI Placeholder & Reporting Remediation

#### Step P3.1 — Harden Weighbridge Concurrency, Queue Bounds, Negative-Net Rejection & Audit/Actor Gates (`ISS-10`, `F10`)
- **Dependencies / Prerequisites**: `R4-04`, `R5-07`, Steps `P0.5`, `P2.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\app\actions\weighbridge.ts`
  - `e:\project\MBM1\src\app\weighbridge\weighbridge-forms.tsx`
  - `e:\project\MBM1\src\lib\validators\schemas.ts` (lines `20-26`)
  - `e:\project\MBM1\tests\inventory\weighbridge-guards.test.ts` (plus existing `tests/weighbridge-race.test.ts` & `tests/adversarial-weighbridge.test.ts`).
- **Exact Technical Specification**:
  1. **Actor & Privilege Gates (`F10` `F-1`/`F-5`)**: Enforce `requireActor(sessionToken)` on `createWeighbridgeTicket`, `completeWeighbridgeTicket`, and `voidWeighbridgeTicket` (with explicit role/control check on `voidWeighbridgeTicket` per `R5-07`), and write `AuditLog` entries for create, complete, and void (`F-4`).
  2. **Validation (`schemas.ts:20-26`)**: Fix `optionalNumber` so negative finite inputs (`num < 0`) trigger a validation error (`ctx.addIssue`) instead of silently converting to `null`.
  3. **Negative-Net Refusal**: Remove `Math.max(0, netWeight)` (`weighbridge.ts:165, 175`). For `INCOMING` (`grossWeight - tareWeight`) and `OUTGOING` (`grossWeight - tareWeight`), if `netWeight <= 0` (or `tareWeight >= grossWeight`), reject cleanly with a descriptive error and retain user form inputs in `weighbridge-forms.tsx`.
  4. **Atomic Second-Weight & Void Guards**: Wrap `completeWeighbridgeTicket` and `voidWeighbridgeTicket` in `prisma.$transaction` using conditional `updateMany({ where: { id, status: "FIRST_WEIGHT" }, data: ... })`; if `count === 0`, return `{ success: false, error: "Ticket was already completed or voided." }` so concurrent completions can never double-complete or overwrite.
  5. **Bounded Allocation Queue (resolving Nov 16 unbounded-queue gap)**: Keep the Nov 16 FIFO allocation queue for `createWeighbridgeTicket` serializing ticket-number assignment, AND add hard bounds:
     - `MAX_ALLOCATION_QUEUE_DEPTH = 25` (immediately fail fast with `"Weighbridge queue busy; please retry"` when exceeded)
     - `ALLOCATION_QUEUE_TIMEOUT_MS = 10_000` (with `AbortController`/cancellation cleanup on timeout so failed callers are evicted cleanly and never leak memory or stall subsequent callers).
- **Verification Gate**:
  - Run `tests/inventory/weighbridge-guards.test.ts`, `tests/weighbridge-race.test.ts`, and `tests/adversarial-weighbridge.test.ts` + new tests for:
    1. Negative weight rejection (both negative number input & `tareWeight > grossWeight`).
    2. Concurrent `Promise.all` second-weight completion (exactly 1 succeeds, others return clean conflict error).
    3. Queue overflow (>25 concurrent requests) & timeout eviction (no hang, queue drains cleanly afterward).
    4. Unauthenticated create/complete/void rejected after enrollment.
- **Rollback / Safety Contingency**: Revert queue wrapper changes while keeping negative-net rejection and atomic `updateMany` status guard (zero schema changes required).

#### Step P3.2 — Fix `getReportData()` Snapshot Consistency & Replace `ReportPage` Print View Raw JSON
- **Dependencies / Prerequisites**: Steps `P0.5`, `P2.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\domain\reports\service.ts`
  - `e:\project\MBM1\src\components\modules\report-page.tsx` (lines `25-121`)
  - `e:\project\MBM1\src\lib\domain\ledger\party-summary.ts` (from Nov 16 candidate).
- **Exact Technical Specification**:
  1. **Snapshot-Consistent `getReportData()` (resolving Nov 16 `17.50` vs `122.50` tear & rejected `BEGIN IMMEDIATE`)**:
     - Do **NOT** use raw `BEGIN IMMEDIATE` inside `reports/service.ts` (which caused write-lock conflicts in the rejected Nov 16 trial `DEVLOG:502`).
     - Instead, execute the 8 report queries **sequentially on a single pinned read transaction** (`prisma.$transaction(async (tx) => { ... }, { maxWait: 10000, timeout: 20000 })`) using SQLite WAL snapshot isolation (under WAL mode from Step `P2.3`, a `SELECT`-only transaction sees a consistent point-in-time snapshot without blocking concurrent writers and without tearing across `Promise.all` connection boundaries!).
     - **Strict `connection_limit=1` Re-Entrancy Rule**: Every helper called inside `getReportData`'s `$transaction(async (tx) => ...)` (including `getPartySummarySnapshot(tx)`, daybook readers, and summary aggregators) **MUST accept `tx` (`Prisma.TransactionClient`) exclusively and NEVER invoke `getDb()` or `getPrisma()` inside `tx`** — because with `?connection_limit=1` (`Step P2.3`), a re-entrant `getDb()` call while `$transaction` holds the single SQLite pool connection deadlocks immediately until `P1008`!
     - Ensure `partyOutstanding` and `collections` inside `getReportData()` read from the unified `getPartySummarySnapshot(tx)` CTE (`party-summary.ts`) using integer-paise calculation discipline (`F12`) so `totalCredit`, `collected`, and `outstanding` match `PartyCollectionPage` and `PartyLedgerPage` down to the paise (`150` / `17.50` / `132.50`, never `-17.50`).
  2. **Replace `ReportPage` Print View Raw JSON (`report-page.tsx:27, 110-117`)**:
     - Remove `JSON.stringify(data, null, 2)` and `<pre>` rendering.
     - Build structured, A4-printable (`a4-print` CSS) tabular sections for:
       - **Daily Closing Report**: Sales Summary table (Date, Bill/Book/Page, Party, Vehicle, Material, Qty + Unit, Final Amount, Paid, Credit), Cash/Bank/GPay/Credit breakdown, Expenses Summary table, Boulder Purchases Summary table, Day Book Opening/Closing reconciliation row.
       - **Party Statement / Outstanding Summary**: Party Name, Total Credit (`₹`), Total Collected (`₹`), Outstanding (`₹`, formatted via `en-IN` INR currency, no USD `$`), plus Monthly Sales by Material and Vehicle Utilization summary tables.
     - Keep `Export Excel` (`exportToExcel`) and `Print/PDF` (`handlePrint()`) aligned with the formatted totals.
- **Verification Gate**:
  - Concurrent-write snapshot test (run under `?connection_limit=1`): start `getReportData()` while a parallel sale + collection write runs -> verify `daily.collections` + `monthly.partyOutstanding` + `daily.salesSummary` obey exact accounting conservation (`totalCredit - collected === outstanding`) with zero torn reads and zero `P1008` pool deadlocks.
  - **10k-row latency benchmark**: benchmark `getReportData()` on a seeded 10,000-row dataset under `?connection_limit=1` and confirm total transaction execution remains well below `maxWait: 10000` / `timeout: 20000` (record p95 ms).
  - Component/render test + Playwright/DOM check: `mode === "print"` renders semantic `<table>` elements with `₹` INR formatting and **zero** `{` / `"` JSON braces from `JSON.stringify`.
- **Rollback / Safety Contingency**: `getReportData` is read-only; no DB schema changes required.

#### Step P3.3 — Reconcile `PartySummary`, `listPartyCollectionSummary()`, `PartyCollectionPage` Error Handling & `PartyCreditPage` Routing
- **Dependencies / Prerequisites**: Steps `P0.4`, `P0.5`, `P3.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\domain\ledger\party-summary.ts`
  - `e:\project\MBM1\src\app\actions\credits.ts`
  - `e:\project\MBM1\src\components\modules\credit-pages.tsx`
  - `e:\project\MBM1\src\app\credit\list\page.tsx`.
- **Exact Technical Specification**:
  1. Ensure `listPartyCollectionSummary()` in `src/app/actions/credits.ts` delegates to the single-CTE SQL query in `src/lib/domain/ledger/party-summary.ts` (eliminating the N+1 `for (const p of parties)` query loop) and returns exact `{ partyName, totalCredit, collected, outstanding }` (matching `PartyCollectionSummary` interface in `credit-pages.tsx:65-70`).
  2. Verify `credit-pages.tsx` checks `if (!res.success || "error" in res)` on **all three** mutation handlers (`PartyCollectionPage`, `EmployeeCreditPage`, `OtherCreditPage`) and never shows `"Collection recorded."` / success banners on `{ success: false, error }`.
  3. **Resolve unmounted `PartyCreditPage`**: Confirm `src/app/credit/list/page.tsx` intentionally routes to `<PartyLedgerPage />` (canonical unified ledger view). Either remove the dead unmounted `PartyCreditPage` export (after checking zero callers across `src/` and `tests/`) or mark it `@deprecated` and ensure all navigation links point to `/credit/list` (`PartyLedgerPage`) with no dead UI path.
- **Verification Gate**:
  - Run `tests/inventory/party-summary.test.ts` (verifies `totalCredit`, `collected`, `outstanding` including credit sales, partial collections, and `PartyPayment` supplier offsets; verifies `handleExportExcel` produces numeric totals with `0` `NaN` cells).
  - Verify failed `savePartyCollection` displays error alert and does not trigger success toast.
- **Rollback / Safety Contingency**: Keep `PartyCreditPage` unused export with `@deprecated` comment if any external test imports it until tests are updated in `P4.2`.

#### Step P3.4 — Implement Functional `FleetPage` (`MaintenanceRecord`, `MaintenanceSchedule`, `VehicleStats`)
- **Dependencies / Prerequisites**: Step `P0.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\components\modules\fleet-page.tsx` (currently 61-line static placeholder)
  - New or existing domain/actions module: `e:\project\MBM1\src\app\actions\fleet.ts` (and `src/lib/validators/schemas.ts` Zod schemas)
  - Existing Prisma models (no schema changes required): `Vehicle`, `MaintenanceRecord`, `MaintenanceSchedule`, `VehicleStats`, `FuelPurchase`.
- **Exact Technical Specification**:
  1. Inspect exact column definitions of `MaintenanceRecord`, `MaintenanceSchedule`, and `VehicleStats` in `prisma/schema.prisma` (do NOT alter columns/models per `GEMINI.md`).
  2. Create server actions in `src/app/actions/fleet.ts` gated by `requireActor(sessionToken)` (`F10`), wrapped in `prisma.$transaction`, emitting `AuditLog` entries and updating `updatedAt` cleanly for sync compatibility:
     - `getFleetOverview()`: loads `Vehicle` list joined with `VehicleStats` (engine hours/km, fuel totals from `FuelPurchase`), active `MaintenanceSchedule` due status, and recent `MaintenanceRecord` history.
     - `saveMaintenanceRecord(input, sessionToken)`: validates non-negative cost/hours/date (`businessTimestampForWrite`), records maintenance log, updates `VehicleStats` engine hours / last service date atomically, and optionally advances matching `MaintenanceSchedule.nextDue*`.
     - `saveMaintenanceSchedule(input, sessionToken)` & `deleteMaintenanceRecord` / `deleteMaintenanceSchedule` (PIN/control-gated per `R5-07`).
  3. Replace the static card in `src/components/modules/fleet-page.tsx` so all 4 tabs (`overview`, `schedules`, `log`, `history`) render real, functional UI:
     - **`overview`**: Vehicle fleet KPI table (Vehicle Number, Type, Current Engine Hours, Next Service Due / Overdue badge, Total Maintenance Spend, Fuel Consumed).
     - **`schedules`**: Create/edit/toggle PM schedule form + active schedule list with due-soon / overdue highlighting.
     - **`log`**: Maintenance entry form (Vehicle selector, Service Type, Engine Hours, Cost, Date, Notes, Payment Mode if linked or standalone maintenance log — clearly labeled so it does not double-count against Expenses unless explicitly linked).
     - **`history`**: Filterable `MaintenanceRecord` table with edit/delete actions and CSV/Excel export.
- **Verification Gate**:
  - Add `tests/fleet/fleet-actions.test.ts` testing: `saveMaintenanceRecord` updates `VehicleStats` atomically, rejects negative cost/hours, enforces `requireActor`, and writes `AuditLog`.
  - Run `npx tsc --noEmit` and render `FleetPage` in headless UI / Next.js build with all 4 tabs interactive and zero placeholder text (`"This module is ready to track..."` removed).
- **Rollback / Safety Contingency**: `FleetPage` only reads/writes existing `MaintenanceRecord`/`MaintenanceSchedule`/`VehicleStats` tables; no schema migration risk.

#### Step P3.5 — Implement Production First-Run Identity Enrollment, Ratified R5 Policy Extensions, `ISS-11`, `F12`, & `9bu` `F-4` Audit Closures
- **Dependencies / Prerequisites**: Steps `P1.1` (signed `R5-01`..`R5-08`), `P1.4`, `P2.6`, `P3.1`, `P3.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - **Production Identity Enrollment & Lockout (`F10`)**: `src/lib/identity/service.ts` (`lines 27-39`), `src/lib/identity/control.ts` (`lines 16-30`), `src/app/actions/users.ts` (`lines 28-62`), `src/app/actions/auth.ts` (`lines 4, 47` on `c881066`), `src/app/actions/settings.ts`, first-run `/setup` UI (`src/app/setup/*`), `prisma/schema.prisma`
  - **Over-Collection (`F08b`)**: `src/app/actions/credits.ts`
  - **Approved `DELETE` & `F04`**: `src/lib/domain/change-requests/decision-service.ts`, additive migration `009_sale_void_and_actor_audit.ts`, Supabase additive migration
  - **`ISS-11` Dual-ID Compensation & Replay**: `src/app/actions/expenses.ts` (`lines 121-132, 218-235`), `src/app/actions/fuel.ts` (`lines 128-155, 193-213`), `src/lib/domain/financial-events/emitter.ts`
  - **`9bu` `F-4` Fail-Closed Audits**: `src/app/actions/expenses.ts:234-238`, `src/app/actions/fuel.ts:209-213`, `src/app/actions/purchases.ts:87-88, 114-115, 131-132, 308-312`, `src/app/actions/credits.ts:297-301, 340-344, 501-504`, `src/app/actions/employees.ts:126-129, 160-163, 171-174, 192-195, 215-285`, `src/app/actions/daybook_offline.ts:56-66` (confirming `src/app/actions/sales.ts:407-417` is already fail-closed)
  - **`F11` GST & `F12` Integer-Paise**: `src/lib/sales-engine.ts`, `src/lib/domain/reports/service.ts`, `src/lib/domain/daybook/*`, `src/lib/domain/ledger/party-summary.ts`
  - **`F05` Retention**: `src/lib/sync/sync-service.ts`, `src/lib/daybook-actions.ts`.
- **Exact Technical Specification** *(executed strictly per ratified `R5-01`..`R5-08`)*:
  1. **Production First-Run Owner-Authorized Enrollment Workflow (`src/lib/identity/service.ts`, `src/lib/identity/control.ts`, `src/app/actions/users.ts`, `/setup` UI — resolving `c881066` deadlock)**:
     - On `c881066`, `isIdentitySetupCompatibilityMode()` returns `false` in `NODE_ENV=production` (`service.ts:35-38`), `saveUser()` throws `"Owner-authorized enrollment is not configured in this build."` (`users.ts:37-38`), `requireControlActor()` throws (`control.ts:29`), and no UI/action sets `CONTROL_PRINCIPAL_KEY` (`service.ts:30-33`).
     - Implement a dedicated production-safe **`bootstrapFirstRunIdentity()`** server action + `/setup` commissioning UI gated by a **one-time owner/installer bootstrap token** (generated on first boot by `desktop/main.js` when `isEnrollmentComplete() === false` and displayed/verified in the native Electron commissioning flow, or verified against a one-time commissioning secret — never hardcoded in source or tests, while keeping `isIdentitySetupCompatibilityMode() === false` in production so unauthenticated `saveUser()` calls still fail closed!).
     - Inside one atomic `prisma.$transaction`, `bootstrapFirstRunIdentity()` must: (a) create the scrypt-hashed owner-authorized control principal account and write `AppMeta[CONTROL_PRINCIPAL_KEY] = controlUser.id`; (b) create `EMP1` and `EMP2` (`role = "worker"`, scrypt-hashed PINs) in `AppUser`; (c) store `AppMeta["website_approver_user:<uid>"]` bindings for `JUDAH`, `VIJAI`, and `AJAI` from Step `P1.4`; (d) set `AppMeta[ENROLLMENT_KEY] = "true"` (`worker_enrollment_completed`), permanently locking bootstrap mode; and (e) emit `AuditLog` rows without PINs, hashes, salts, or session tokens.
     - Also connect `P2.6`'s `MBM_SYNC_*` DPAPI setup step inside the same first-run `/setup` flow using the one-time bootstrap token before `ENROLLMENT_KEY` locks closed.
  2. **`F08b` Over-Collection (`credits.ts`)**: Per `R5-02` decision — if Option A (block), compute `outstanding` inside `prisma.$transaction` using `party-summary.ts` (in integer paise) and reject `totalAmount > outstanding` (with `1` paise tolerance or exact integer-paise check) with exact shortfall/excess message; if Option B (advance), require explicit `allowAdvance: true` flag and label ledger entry `"CUSTOMER_ADVANCE"`.
  3. **`F06` Approved `DELETE` Apply & Refunds (`decision-service.ts`)**: Per `R5-03` decision — implement Option A (**Compensating Void** via additive `voided_at` / `void_reason` / `void_change_request_id` columns in new migration `009_sale_void_and_actor_audit.ts`, preserving `GEMINI.md` never-delete/never-rename rules) so approving a `DELETE` `ChangeRequest` voids the sale atomically, emits a compensating `SALE_VOIDED` `FinancialEvent`, reverses `InventoryStock` & `PartyLedger`, and recalculates `DayBook`. Update `decision-service.ts` refund logic per Sub-decision `3b`.
  4. **`F04` Expense/Fuel Immutability & `actor` Column**: Add nullable additive `actor_user_id` / `actor_name` columns on `FinancialEvent` and `AuditLog` (`009_sale_void_and_actor_audit.ts` + additive Supabase migration) and convert `expenses.ts`/`fuel.ts` edits to compensating events rather than mutating existing `FinancialEvent` rows in place.
  5. **`ISS-11` `Expense.sourceEventId` vs `FinancialEvent.eventId` Identity & Compensation Closure (`expenses.ts`, `fuel.ts`, `emitter.ts`)**:
     - Preserve existing dual-ID linkage contract (`FinancialEvent.correlationId` / `entityId = expense.id`; `Expense.sourceEventId` / `FuelPurchase.sourceEventId` mirror UUID) without breaking existing rows, AND fix the asymmetry in `fuel.ts:195-205` (`deleteFuelPurchase` currently deletes `dayBookExpenseEntry` only by `financialEvent.eventId`, unlike `expenses.ts:221-227` which matches `[id, row.sourceEventId, eventIdToDelete]`): update `deleteFuelPurchase` to clean up `[expense.id, expense.sourceEventId, row.sourceEventId, financialEvent?.eventId]` inside `prisma.$transaction` so zero orphaned `DayBookExpenseEntry` or `FinancialEvent` rows remain on create -> edit -> delete or replay.
  6. **`9bu` `F-4` Fail-Closed Audit Enforcement & Missing Module Audits**:
     - Eliminate **every** warn-only or swallowed `try { await writeAuditEvent(...) } catch` block on mutation/delete paths (`src/app/actions/expenses.ts:234-238`, `src/app/actions/fuel.ts:209-213`, `src/app/actions/purchases.ts:87-88, 114-115, 131-132, 308-312`, `src/app/actions/credits.ts:297-301, 340-344, 501-504`, `src/app/actions/employees.ts:126-129, 160-163, 171-174, 192-195`), making every mutation/deletion fail closed identically to `sales.ts:407-417` (`FULL60`) and `daybook-actions.ts:72` (`FULL69`).
     - Add mandatory `requireActor(sessionToken)` + fail-closed `writeAuditEvent(tx, ...)` inside `$transaction` for:
       - **DayBook opening-balance overrides** (`src/app/actions/daybook_offline.ts:56-66` `saveDayBookOpeningBalances` / `setDayBookOpeningBalances`, recording `before` and `after` opening cash/bank balances, `businessDate`, and actor attribution, plus PIN/control gate per `R5-07`);
       - **Employee-ledger mutations** (`src/app/actions/employees.ts:215-285` `saveEmployeeLedgerEntry`, recording `EmployeeLedger` + mirrored `Expense` + actor attribution).
  7. **`F10` Persistent Lockout & Legacy PIN Retirement (`F-8`)**: Persist failed auth/PIN attempt lockouts in SQLite (`AppMeta` or `AuthLockout` additive table) instead of the in-memory `Map`s at `src/app/actions/auth.ts:4, 47` (`failedAttempts` and `userAttempts` on `c881066`) so restarts cannot clear brute-force counters; remove hardcoded `"8888"`/`"7711"` default PIN strings from `settings.ts` / bootstrap paths (preserving existing `global_settings` columns in schema per `GEMINI.md` without renaming/dropping them, marking them deprecated/unused once all routes enforce scrypt `AppUser` + `requireControlActor`).
  8. **`F11` GST, `F12` Integer-Paise Discipline & Historical Date-Row Boundary (`src/lib/sales-engine.ts`, `reports/service.ts`, `credits.ts`, `daybook`)**:
     - Apply `R5-04` (`F11`) in `src/lib/sales-engine.ts` (per-material additive `gst_rate`/`hsn_code` if Option B, or confirmed 5% intra-state disclaimer if Option A) and `R5-05` (strict `TONS`/`CFT` unit separation).
     - **`F12` `Float` Preservation & Integer-Paise Arithmetic**: Per `GEMINI.md`, **preserve all existing `Float` money columns in `prisma/schema.prisma`** (do NOT rename or alter column types in place); enforce integer-paise arithmetic (`Math.round(val * 100)` integer additions/subtractions/GST/discount rounding before converting back to 2-decimal rupees) across `src/lib/sales-engine.ts`, `party-summary.ts`, `reports/service.ts`, `credits.ts`, and `daybook/service.ts`.
     - **`F12` Historical Wrongly-Keyed Date-Row Boundary**: Explicitly document and enforce that legacy rows written prior to `business-date.ts` (`c881066`) retain their existing `DayBook.businessDate` keys (never silently rewritten or deleted in place per `GEMINI.md`), and delete/recalculation paths (`expenses.ts:219-235`) resolve affected books via projection `dayBookId` rather than re-deriving dates (reconciling any legacy test DBs via audited clean-start truncation in `P7.4` if ratified under `R5-06`).
  9. **`F05` Retention Policy (`sync-service.ts`, `daybook-actions.ts`)**: If `R5-01` = Option A, keep `purgeOldSupabaseData()` & `purgeOldAuditLogs()` permanently disabled with explicit documentation; if Option B, implement verified archive-export-and-checksum gate prior to pruning.
- **Verification Gate**:
  - Dedicated tests added/updated in:
    - `tests/money-correctness/auth-boundaries.test.ts`: production enrollment (`NODE_ENV=production`, no `MBM_TEST_ROOT`) fails closed on unauthenticated `saveUser()` / `requireControlActor()`, succeeds once via `bootstrapFirstRunIdentity()` with valid bootstrap token (setting `CONTROL_PRINCIPAL_KEY`, `EMP1`/`EMP2`, `website_approver_user:<uid>`, `ENROLLMENT_KEY`), rejects a second bootstrap attempt, persists lockouts across simulated restarts, and passes with zero `"8888"`/`"7711"` default bypass;
    - `tests/request-approval/request-approval.test.ts`: approved `DELETE` compensating void + stock/DayBook/ledger reversal;
    - `tests/inventory/party-summary.test.ts`: `F08b` over-collection rule + `F12` integer-paise boundary cases (`100.10 - 99.90 === 0.20`, `132.50` / `17.50` / `150.00`);
    - `ISS-11` & `F-4` audit tests: `saveExpense` -> `deleteExpense` and `saveFuelPurchase` -> `deleteFuelPurchase` leave `0` orphan `FinancialEvent` / `DayBookExpenseEntry` rows; simulated `writeAuditEvent` failure rolls back `deleteExpense` / `deleteFuelPurchase` / `deleteIncomingBoulder` / `deletePartyCollection`; `saveDayBookOpeningBalances` and `saveEmployeeLedgerEntry` emit `AuditLog` entries with actor attribution.
  - Verify `prisma/schema.prisma` + `009_*` SQLite migration + additive Supabase SQL migration preserve 100% of existing column names, IDs, and historical data (`GEMINI.md`).
- **Rollback / Safety Contingency**: Additive migrations (`009_*`) only add nullable columns/tables; feature flags keep `DELETE` apply / `F08b` fail-closed if disabled.

#### Step P3.6 — Verify Protected Book/Slip Entry Flow & `F09` Delivery Gate Posture
- **Dependencies / Prerequisites**: Step `P3.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\app\actions\sales.ts:119-171` (`getLastBookPage`, `checkDuplicateSaleBookNumber`)
  - `e:\project\MBM1\src\components\modules\sales-entry-form.tsx:171-187, 290-307`
  - `e:\project\MBM1\src\lib\sync\delivery-gate.ts` & `cutover-manifest.ts`.
- **Exact Technical Specification**:
  1. Audit `sales.ts` and `sales-entry-form.tsx` after all Phase 3 edits to guarantee the book/slip workflow is 100% intact:
     - Auto-increment `pageNumber` (`1..100` -> next `bookNumber`, page `1`) across both `outgoingSale` and `incomingBoulder`.
     - Manual/non-sequential entry permitted; duplicate check shows confirmation prompt and allows proceed on confirm.
  2. Audit `delivery-gate.ts` (`F09`): confirm all 29 models default fail-closed to `"legacy"` for launch safety until live legacy sync + shadow reconciliation (`Step P6.3`) verify zero mismatches. Do **not** flip unverified deferred models to `"outbox"` prematurely.
- **Verification Gate**:
  - Unit/UI test covering `getLastBookPage` (page `100` rollover to next book), `checkDuplicateSaleBookNumber` (detects `outgoingSale` AND `incomingBoulder` match), and soft confirm override in `sales-entry-form.tsx`.
  - `getAllDeliveryModes()` returns `"legacy"` for all 29 models by default.
- **Rollback / Safety Contingency**: `resetDeliveryModes()` immediately reverts any runtime cutover to `"legacy"`.

#### Step P3.7 — `T21` Multi-Quarry Isolation Strategy (Deferred Scope Confirmation or Additive Prep)
- **Dependencies / Prerequisites**: `R5-09`, Step `P1.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `prisma/schema.prisma`, `src/lib/sync/outbox.ts`, `src/lib/sync/sync-service.ts`, `supabase/migrations/20260828031041_phase5_generic_outbox_dispatch.sql`
  - Remote `MBM1` table `public.global_settings` (`id = 'default'`, additive `quarry_site_id` column) & local `AppMeta` (`"quarry_site_id"`).
- **Exact Technical Specification**:
  1. **If `R5-09` = Option A (Single-Quarry Palakkad Launch — Recommended)**:
     - Add an additive nullable column `quarry_site_id TEXT DEFAULT 'palakkad-main'` to `GlobalSettings` (`prisma/schema.prisma` in `009_*` / `010_*` AND Supabase `public.global_settings` via additive SQL migration, updating `9hg`'s explicit column-allowlist `SELECT` policy for `mbm-desktop-sync@mbm.invalid` on `public.global_settings` to include `quarry_site_id` while continuing to exclude `admin_pin`/`delete_pin`).
     - Verify local `AppMeta["quarry_site_id"]` (`"palakkad-main"`) against remote `MBM1` `public.global_settings` (`WHERE id = 'default'`).`quarry_site_id` during every cloud sync handshake; if the remote row is missing, null, or mismatched, fail closed before pushing/pulling so a second quarry workstation/database cannot accidentally collide on `"default"` singletons (`GlobalSettings`, `SyncState`, `DeviceIdentity`) or `id` upserts.
     - Document the post-launch additive `T21` migration blueprint (`quarry_id TEXT NOT NULL DEFAULT 'palakkad-main'` across all 29+ tables, composite RLS `quarry_id = auth_quarry_id()`, and scoped `apply_outbox_event`) for future second-quarry onboarding.
  2. **If `R5-09` = Option B (Pre-Launch Multi-Quarry)**:
     - Execute a dedicated additive migration phase (`010_add_quarry_id.ts` + Supabase additive migration) adding nullable->backfilled `quarry_id` across all 36 tables, 6 views, and `apply_outbox_event` before Phase 6.
- **Verification Gate**:
  - Under Option A: simulated sync where local `AppMeta["quarry_site_id"]` differs from remote `public.global_settings.quarry_site_id` (`"palakkad-main"`) fails closed with `"Site mismatch: this cloud project is locked to palakkad-main"`.
- **Rollback / Safety Contingency**: Site-lock guard is metadata-only and non-destructive.

---

### Phase 4 — Test Runner Unification & CI Pipeline Hardening

#### Step P4.1 — Fix `tests/sync-completeness.test.ts` vs `WeighbridgeTicket` Exclusion Contract (`v2.4.9`)
- **Dependencies / Prerequisites**: Step `P0.5`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\sync\sync-config.ts`
  - `e:\project\MBM1\tests\sync-completeness.test.ts` (line `30`).
- **Exact Technical Specification**:
  1. Reconcile the `v2.4.9` `WeighbridgeTicket` sync exclusion explicitly: decide based on `c881066` vs `v2.4.9` whether `WeighbridgeTicket` is local-only (`EXCLUDED_LOCAL_ONLY_MODELS` explicit allowlist in `sync-config.ts` and `sync-completeness.test.ts`) OR synced with `c881066` schema.
  2. If `WeighbridgeTicket` remains intentionally local-only (per `v2.4.9` `docs/_temp/weighbridge_sync_fix.md` & `sync-config.ts:173-176, 211`), declare `export const SYNC_EXCLUDED_MODELS = ["WeighbridgeTicket"] as const` explicitly in `sync-config.ts` and update `tests/sync-completeness.test.ts` to assert that every model in `SYNC_MODEL_CONFIG` is either in `PULL_ORDER`/`DIRECT_PUSH_MODELS` OR explicitly listed in `SYNC_EXCLUDED_MODELS` — never silently omitted!
- **Verification Gate**:
  - `cmd /c "npx vitest run tests/sync-completeness.test.ts tests/schema-consistency.test.ts"` passes `100%` (fixing the currently failing local baseline).
- **Rollback / Safety Contingency**: Revert exclusion array if `WeighbridgeTicket` cloud sync is required.

#### Step P4.2 — Unify `vitest.config.mts` & `package.json` `test` / `verify:all` Scripts
- **Dependencies / Prerequisites**: Steps `P0.4`, `P3.1`–`P3.7`, `P4.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\vitest.config.mts`
  - `e:\project\MBM1\package.json` (`"test"`, `"verify:all"`, `"test:unit"`, `"test:integration"`)
  - All test directories under `e:\project\MBM1\tests/` (including `tests/request-approval/*`, `tests/inventory/*`, `tests/fleet/*`, `tests/iss-02-*`, `tests/money-correctness/*`, `tests/sync-diagnostic/*`, `tests/cashbook-shared/*`, `tests/payment-mode-diagnostic/*`, `tests/f08-tx-atomicity/*`, plus standalone `adversarial-weighbridge.test.ts`, `weighbridge-race.test.ts`, `challenger-kb025.test.ts`, `m2-resilience-verification.test.ts`, `m2_r3_challenger2.test.ts`).
- **Exact Technical Specification**:
  1. Audit every `.test.ts` and `.cjs` test file in `tests/` and classify each into:
     - **Vitest-native suites**: wire into `vitest.config.mts` (or split `vitest.workspace.ts` / project configs for tests needing isolated SQLite temp DBs under `<appDataDir>/scratch/teamwork_tmp/` or `.tmp-test/`).
     - **Standalone `tsx` / `node` DB-harness scripts**: wire into `npm run test:harness` so zero orphan test files sit unexecuted.
  2. Eliminate `db-push`-only blind spots noted in Nov 26 Status Report (`DEVLOG`/Status Report line 32): add an explicit end-to-end **real-migration test** (`001` -> `002` -> ... -> `009` via `runMigrations()`) that runs `request-approval`, `weighbridge-guards`, `party-summary`, and `reports/service` tests against a **migrated** SQLite database (not just `prisma db push`).
  3. Update `package.json`: `"test"` runs all Vitest suites + `tsx` suites cleanly; `"verify:all"` runs `npx tsc --noEmit && npm run lint && npm test && npx prisma validate && npm run build && node scripts/validate-build.js`.
- **Verification Gate**:
  - `cmd /c "npm run verify:all"` passes `100%` locally with 0 skipped failure suites and 0 TypeScript/lint errors.
- **Rollback / Safety Contingency**: Keep isolated per-folder `vitest.config.ts` files working if parallel workspace execution hits Windows file-lock contention (`fileParallelism: false` or isolated temp DB paths per test file).

#### Step P4.3 — Harden `.github/workflows/ci.yml`
- **Dependencies / Prerequisites**: Step `P4.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\.github\workflows\ci.yml` (lines `1-33`).
- **Exact Technical Specification**:
  1. Expand triggers in `.github/workflows/ci.yml` from `branches: [main]` only to `branches: [main, "repair/**", "remediation/**"]` on both `push` and `pull_request`.
  2. Add explicit CI steps after `npm ci` and `npx prisma generate`:
     - `npx prisma validate`
     - `npx tsc --noEmit`
     - `npm run lint`
     - `npm test` (unified Vitest + `tsx` harness)
     - `npm run phase1:verify && npm run phase2:verify && npm run phase3:verify && npm run phase4:verify && npm run phase5:verify && npm run phase6:verify && npm run phase7:verify` (using offline flags where supported)
     - `npm run build`
     - `node scripts/validate-build.js`
  3. Add an automated **secret & private-data guard step** in CI verifying that `.env*`, `*.db`, `*.sqlite`, and real vehicle plates never appear in git-tracked files or `.next/standalone` / `extraResources`.
- **Verification Gate**:
  - Push `remediation/v2.5-release-prep` (after `P0.2` PAT renewal) and confirm GitHub Actions `CI` workflow triggers automatically on `windows-latest` and turns green (`100%` steps pass).
- **Rollback / Safety Contingency**: Temporarily mark slow `phase*` harness scripts as separate parallel CI jobs on `windows-latest` if single-job runtime exceeds budget.

---

### Phase 5 — `MBM-Owner-Dashboard` (`7038ab0`) Gap Closure & Production Vercel Deployment

#### Step P5.1 — Close Remaining 5 Code Gaps on `MBM-Owner-Dashboard @ repair/review-mbm-2026-11-10` (`7038ab0`)
- **Dependencies / Prerequisites**: Steps `P0.2`, `P1.3`, `P1.4`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Repo: `judahwilson-v/MBM-Owner-Dashboard` (`repair/review-mbm-2026-11-10` @ `7038ab0`)
  - Exact files:
    - `src/lib/approvals/identity.ts:7-10`
    - `src/app/page.tsx:23,49`, `src/app/sales/page.tsx:52,83`, `src/app/boulder/page.tsx:48,67`
    - `src/lib/erp-read-contract.ts:2`
    - `supabase_rls_setup.sql` (stale root SQL)
    - Supabase views `website_outgoing_sales` & `website_incoming_boulder` (additive view column `unit` if projected).
- **Exact Technical Specification**:
  1. **Align `websiteMembership()` with `ownerPrincipalAllows()` (`src/lib/approvals/identity.ts:7-10`)**: Ensure `approvals/page.tsx` and `approvals/actions.ts` (`submitDecision`) verify BOTH `website_approver_principals.active === true` AND `ownerPrincipalAllows(user.id, membership)` (checking `MBM_OWNER_LOGIN_BINDINGS`), closing the gap between middleware and direct server-action calls.
  2. **Dynamic/Accurate `unit` Labels (`page.tsx:49`, `sales/page.tsx:52,83`, `boulder/page.tsx:48,67`)**: Add `unit` projection via `CREATE OR REPLACE VIEW public.website_outgoing_sales` and `website_incoming_boulder` in Supabase (additive view column; no table rename/reset per `GEMINI.md`), and update Dashboard pages to display `row.unit ?? "CFT"` / `row.unit ?? "Tons"` rather than hardcoded literals.
  3. **Integer-Cent `monthlyDifference` (`src/app/page.tsx:23`)**: Replace `const monthlyDifference = revenue - recordedExpenses` (JS float subtraction) with `BigInt` 2-decimal paise subtraction via the existing `moneySum` / integer-cent helper in `erp-read-contract.ts`.
  4. **Unused `ERP_TABLES.partyLedger` Constant (`src/lib/erp-read-contract.ts:2`)**: Remove the unused `'party_ledger'` constant (which has no `website_party_ledger` view in `Q2` SQL and is unreachable under `9gz` RLS) — or add an explicit read-only `website_party_ledger` `security_barrier` view if party balances are surfaced on the Owner Dashboard.
  5. **Remove Stale Root `supabase_rls_setup.sql`**: Delete the obsolete demo SQL file (`party_ledgers` typo + dummy phone login) so operators cannot accidentally run it against `MBM1`.
- **Verification Gate**:
  - `npm run lint && npx tsc --noEmit && npm run build` passes cleanly in `MBM-Owner-Dashboard`.
  - Unit test confirms `websiteMembership()` rejects an active DB row whose UID is absent from `MBM_OWNER_LOGIN_BINDINGS`, and `monthlyDifference` avoids IEEE 754 drift (e.g., `100.10 - 99.90 === 0.20`).
- **Rollback / Safety Contingency**: Keep branch commits atomic so any UI view tweak can be reverted independently of `Q2` SQL views.

#### Step P5.2 — Configure Vercel Environment Variables & Branch Deployment Settings
- **Dependencies / Prerequisites**: `R4-03`, Steps `P1.4`, `P5.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Vercel project for `mbm-owner-dashboard.vercel.app`
  - `MBM-Owner-Dashboard` `vercel.json` (currently sets `"deploymentEnabled": { "repair/review-mbm-2026-11-10": false }`).
- **Exact Technical Specification**:
  1. In Vercel Project Settings -> **Environment Variables** (Production & Preview), configure:
     - `NEXT_PUBLIC_SUPABASE_URL` = `https://slgkzhchczgvfhryejqu.supabase.co`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = current project `anon` publishable key (never service-role / secret key)
     - `MBM_OWNER_LOGIN_BINDINGS` = exact 3-owner JSON from Step `P1.4` (`JUDAH`, `VIJAI`, `AJAI` usernames, emails, and `authUserId` UUIDs).
  2. Verify Vercel Production Branch is `main` (ready for Step `P5.3` promotion) and confirm `SUPABASE_SERVICE_ROLE_KEY` is **NOT** set or required in Vercel runtime.
- **Verification Gate**:
  - Vercel preview build (or local production build with `.env.local` mirroring Vercel vars) boots without throwing `MBM_OWNER_LOGIN_BINDINGS` errors, and `/login` renders the username form (`JUDAH`, `VIJAI`, `AJAI`).
- **Rollback / Safety Contingency**: `MBM_OWNER_LOGIN_BINDINGS` failure fails closed to `/access-denied` / `401` without leaking data.

#### Step P5.3 — Promote `7038ab0+` to `MBM-Owner-Dashboard` `main` & Verify Live Vercel Production
- **Dependencies / Prerequisites**: Steps `P1.5`, `P5.1`, `P5.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `judahwilson-v/MBM-Owner-Dashboard` `main` (replacing `cee3e40`)
  - Live deployment `https://mbm-owner-dashboard.vercel.app`.
- **Exact Technical Specification**:
  1. Merge `repair/review-mbm-2026-11-10` (`7038ab0+`) into `MBM-Owner-Dashboard` `main` via fast-forward or PR merge (preserving `vercel.json` deploy guard).
  2. Wait for Vercel Production deployment to finish and replace `cee3e40`.
  3. Execute live production verification checklist on `https://mbm-owner-dashboard.vercel.app`:
     - Unauthenticated `GET /` -> `307` redirect to `/login` (showing username/password form, NOT old email login).
     - `GET /customer/dashboard` -> redirects to `/customer/login` showing `"Customer portal not available"`.
     - Sign in as `JUDAH`, `VIJAI`, and `AJAI` -> lands on Owner Overview (no `party_ledgers` error, `Asia/Kolkata` date bounds, explicit scope disclaimers `"Latest 50 records only..."`, `"Not a profit calculation"`, `"Cloud sync completeness is not verified here"`).
     - Visit `/approvals` -> loads `website_approval_requests` cleanly (`0` pending initially or test fixtures).
     - Click `Logout` (`logout()` server action) -> `sb-slgkzhchczgvfhryejqu-auth-token*` cookies cleared; subsequent `GET /` redirects to `/login`.
     - Verify `POST /api/owner/session` & `GET /api/owner/dashboard` with Bearer token (`200`), invalid token (`401`), and `DELETE /api/owner/session`.
- **Verification Gate**:
  - All 6 live checks on `https://mbm-owner-dashboard.vercel.app` pass; zero console/500 errors; old `cee3e40` email login is gone.
- **Rollback / Safety Contingency**: Instant Vercel Production rollback to previous deployment or `git revert` if an unexpected runtime error occurs (though `cee3e40` should not be left exposed once Data API is ON).

---

### Phase 6 — Live Desktop-Cloud-Dashboard E2E Roundtrip & Approval Bridge Wiring

#### Step P6.1 — Wire `websiteProviderTransport` (`provider-adapter.ts` & `decision-bridge.ts`) in Desktop Sync Lifecycle
- **Dependencies / Prerequisites**: Steps `P1.5`, `P2.6`, `P3.5`, `P5.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\website\provider-adapter.ts`
  - `e:\project\MBM1\src\lib\website\decision-bridge.ts`
  - `e:\project\MBM1\src\lib\sync\sync-service.ts` / `auto-sync.ts` / `reconnect-delivery.ts`
  - Supabase tables: `website_change_requests`, `website_decision_intents`, RPCs: `website_claim_decision`, `website_acknowledge_decision`.
- **Exact Technical Specification**:
  1. Remove the unwired stub barrier (`"This file creates no client and is not in auto-sync"`) in `provider-adapter.ts` / `decision-bridge.ts` by binding them to the authenticated `mbm-desktop-sync@mbm.invalid` Supabase client from `src/lib/supabase/client-sync.ts` (single-flight `exclusive()`, `VERIFY_EVERY_MS = 60_000`, `30s` backoff).
  2. Integrate `decision-bridge.ts` into the desktop sync/poll cycle (`reconnect-delivery.ts` / manual sync):
     - **Outbound**: Push pending `ChangeRequest` rows (sale edits/voids) to `website_change_requests` with `recordFingerprint` (`008`) and idempotency key.
     - **Inbound**: Poll/claim owner decisions via `website_claim_decision`, apply locally inside `prisma.$transaction` via `decision-service.ts` (rejecting mismatched fingerprints/forks fail-closed), and acknowledge completion/failure via `website_acknowledge_decision`.
  3. Ensure zero `global_settings` credential fields or `AppUser` scrypt hashes are ever pushed through the website bridge.
- **Verification Gate**:
  - Integration test against mocked/staging Supabase client verifies: push `PENDING` request -> claim `APPROVED` decision -> local `applyApprovedChangeRequest()` -> `website_acknowledge_decision` called once; replay/duplicate claim is idempotent.
- **Rollback / Safety Contingency**: Feature flag `MBM_WEBSITE_BRIDGE_ENABLED=false` halts bridge polling cleanly while leaving local `ChangeRequest` approval via owner PIN/local review functional.

#### Step P6.2 — Execute Live Desktop <-> Supabase <-> Owner Dashboard End-to-End Roundtrip QA
- **Dependencies / Prerequisites**: Steps `P4.3`, `P5.3`, `P6.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Staging/test desktop SQLite DB + Live `MBM1` Supabase + Live `mbm-owner-dashboard.vercel.app` (using clearly tagged QA test records cleaned up before `P7.4`, or dedicated staging Supabase branch if available).
- **Exact Technical Specification**:
  Execute the full E2E matrix using **real compiled Next.js / Electron runtime** (superseding lost Nov 16 artifacts `R4-06`):
  1. **Offline Write & Reconnect Sync (`ISS-09`)**: Disconnect internet -> create `OutgoingSale` (`CFT`), `IncomingBoulder` (`TONS`), `Expense` (`BANK`), `PartyCollection` (`CASH`), `CashTransfer` -> confirm `app-shell.tsx` shows accurate pending count (`0` false `149` bootstrap pending!) -> reconnect -> verify `deliverPendingOnPoll` syncs cleanly to `MBM1` and appears on `mbm-owner-dashboard.vercel.app`.
  2. **Cursor & Retry Invariants (`ISS-03`, `ISS-04`, `ISS-05`, `ISS-07`)**: Simulate transient network drop mid-pull/push -> verify cursors never jump past failed tables or held deletes.
  3. **Approval Roundtrip (`F06`, `WS-04`)**: Employee (`EMP1`) submits sale quantity edit `ChangeRequest` -> Desktop syncs request to `website_change_requests` -> Owner (`JUDAH` / `VIJAI` / `AJAI`) approves on `https://mbm-owner-dashboard.vercel.app/approvals` -> Desktop claims via `website_claim_decision`, runs `decision-service.ts`, updates `InventoryStock` (`CFT`), `PartyLedger`, `DayBook`, and acknowledges -> Owner Dashboard updated view reflects corrected totals.
  4. **Approved `DELETE` Void Roundtrip (`R5-03`)**: Submit & approve `DELETE` `ChangeRequest` -> verify compensating `SALE_VOIDED` reversal matches local & cloud balances.
  5. **Negative Tests**: Unauthorized employee cannot approve own `ChangeRequest` (self-approval refused); mismatched `recordFingerprint` fails closed; over-collection obeys `R5-02`.
- **Verification Gate**:
  - All 5 E2E scenarios pass with captured screenshots, sanitized sync logs, and SQL parity check (`SQLite totals === Supabase view totals === Owner Dashboard UI totals`).
- **Rollback / Safety Contingency**: Clean up QA test rows via audited pre-launch cleanup before `P7.4`.

#### Step P6.3 — Validate `F09` Shadow Outbox Reconciliation (`phase4:verify`–`phase6:verify`)
- **Dependencies / Prerequisites**: Step `P6.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `e:\project\MBM1\src\lib\sync\delivery-gate.ts`, `cutover-manifest.ts`, `outbox.ts`
  - `scripts/test-phase4-outbox.ts`, `scripts/test-phase5-outbox.ts`, `scripts/test-phase6-observability.ts`.
- **Exact Technical Specification**:
  1. Run `npm run phase4:verify`, `npm run phase5:verify`, `npm run phase6:verify` on the reconciled codebase.
  2. Optionally enable `"shadow"` mode (NOT `"outbox"`) in a controlled QA run for the 5 `MIGRATED` models (`Party`, `Material`, `Employee`, `GlobalSettings`, `Vehicle`) to verify `apply_outbox_event` reconciliation produces 0 mismatches against legacy push.
  3. Keep production default in `delivery-gate.ts` as `"legacy"` for all 29 models (`F09` safe posture) until persistent DB-backed delivery-mode configuration + remaining 24-model outbox migration is scheduled post-v2.5 launch.
- **Verification Gate**:
  - `phase4:verify`, `phase5:verify`, `phase6:verify` exit `0`; `getAllDeliveryModes()` defaults 29/29 models to `"legacy"`.
- **Rollback / Safety Contingency**: `resetDeliveryModes()` reverts all models to `"legacy"` immediately.

---

### Phase 7 — Windows NSIS Installer QA & 4-Stage `MBM-Quarry-ERP-updates` Repo Privacy Split

#### Step P7.1 — Build & QA Windows NSIS Installer on Clean Spare Windows PC/VM
- **Dependencies / Prerequisites**: `R4-07` (spare Windows PC/VM), Steps `P2.1`, `P2.2`, `P2.6`, `P3.5`, `P4.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `release-v2/MBM-Quarry-V2-Setup-<version>.exe` (NSIS x64 one-click installer built via `npm run electron:build-win`)
  - Installed `%LOCALAPPDATA%\Programs\MBM Quarry V2\resources\` & `%APPDATA%\MBM Quarry V2\quarry.db`.
- **Exact Technical Specification**:
  1. Run `npm run electron:build-win` on Windows build host.
  2. Inspect unpacked `resources/` directory inside `release-v2/win-unpacked/resources/` to confirm:
     - **ZERO** `local.db`, **ZERO** `production.env` / `.env*`, **ZERO** hardcoded vehicle/party/employee lists.
  3. Install on a **clean spare Windows PC/VM** (never previously containing `quarry.db`) and verify:
     - **Fresh Boot & First-Run Enrollment (`NODE_ENV=production`)**: App launches cleanly without any `"Database Error"` modal (`desktop/main.js:249-261` removed), runs migrations `001`–`008`/`009`, passes `verifySchemaSync` all-column gate, and launches the production First-Run Owner-Authorized Enrollment & DPAPI Credential Bootstrap wizard (`P2.6` + `P3.5`) — test with disposable QA credentials to verify `CONTROL_PRINCIPAL_KEY`, QA worker accounts, and `MBM_SYNC_*` DPAPI store initialize cleanly with zero enrollment deadlock, and verify bootstrap permanently locks closed afterward.
     - **Single-Instance (`desktop/main.js`)**: Clicking desktop shortcut while running brings existing window to focus (`'second-instance'`).
     - **Backup, Recovery & Factory Reset**: Trigger manual/pre-update backup -> verifies `VACUUM INTO` creates valid `.sqlite` in `Documents\MBM-Backups`; test `/api/database/import` & `assertRestartNotRequired`; verify `Factory Reset` fallback (atomic `quarry.db` + `-wal` + `-shm` backup to `Documents\MBM-Backups` behind two-step native confirmation) when `nextProcess` is stopped.
     - **Print/Excel Visual QA**: Print *ReportPage* (Daily Closing + Party Statement) to Microsoft Print to PDF & physical printer; open exported `.xlsx` in Excel/LibreOffice to confirm formatted tables (zero raw JSON, zero `NaN` columns, proper `₹` INR formatting).
     - **Graceful Exit**: Quit app -> verify Task Manager shows `0` orphaned `MBM Quarry V2.exe` or `node.exe` processes.
     - **Upgrade Preservation (`GEMINI.md`)**: Install `v(N+1)` over `v(N)` with existing transactions -> verify 100% of `quarry.db` records survive upgrade intact.
- **Verification Gate**:
  - Signed-off Windows QA checklist with zero installer/runtime failures and clean `resources/` audit.
- **Rollback / Safety Contingency**: Do not publish GitHub release if any installer/upgrade/resource-leak check fails.

#### Step P7.2 — Execute Stages 1 & 2 of `MBM-Quarry-ERP-updates` 4-Stage Privacy Split (`github_exposure_plan.txt`)
- **Dependencies / Prerequisites**: `R4-08`, `R5-10`, Step `P7.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - New public GitHub repository: `judahwilson-v/MBM-Quarry-ERP-updates` (installer artifacts & `latest.yml` releases ONLY — zero source code)
  - `e:\project\MBM1\package.json:151-158` (`build.publish[0].repo`, preserving `"releaseType": "draft"`)
  - `e:\project\MBM1\.github\workflows\release.yml:46` (remove or update public `CHANGELOG.md` link pointing to `MBM-Quarry-ERP` before `MBM-Quarry-ERP` goes private).
- **Exact Technical Specification** *(strictly preserving `electron-updater` & draft-first `release.yml` contract)*:
  1. **Stage 1 (Prepare `MBM-Quarry-ERP-updates`)**: Create public repository `judahwilson-v/MBM-Quarry-ERP-updates` containing only a minimal `README.md` (explaining it hosts signed/packaged desktop updates only) and an initial release-tag capability; verify no source code is pushed there.
  2. **Stage 2 (Transition Dual-Publish Release)**:
     - Update `package.json:155` `"repo": "MBM-Quarry-ERP-updates"` (keeping `"provider": "github"`, `"owner": "judahwilson-v"`, `"releaseType": "draft"`).
     - Update `.github/workflows/release.yml:46` release notes so they do NOT link to private `MBM-Quarry-ERP/blob/main/docs/CHANGELOG.md` (inline summarized release notes instead), while **preserving** the draft creation -> `npm run electron:publish` -> `.blockmap` upload -> `latest.yml` assertion -> `gh release edit --draft=false` pipeline!
     - Configure `.github/workflows/release.yml` (via a dedicated scoped `UPDATES_REPO_TOKEN` secret in `MBM-Quarry-ERP` Actions secrets):
       - Every `gh release` command (`create`, `view`, `upload`, `edit --draft=false`) and `npm run electron:publish` step targeting `MBM-Quarry-ERP-updates` **MUST explicitly pass `--repo judahwilson-v/MBM-Quarry-ERP-updates` and `GH_TOKEN: ${{ secrets.UPDATES_REPO_TOKEN }}`** (otherwise `gh` defaults to the caller repository `MBM-Quarry-ERP` and fails with permissions/target mismatch!).
       - Reserve `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` **only** for the Stage-2-only legacy dual-attach to `judahwilson-v/MBM-Quarry-ERP` (for this single transition version `v2.5.0`) so any legacy `v2.4.8` client pointing at `MBM-Quarry-ERP` auto-updates onto a client whose `app-update.yml` points to `MBM-Quarry-ERP-updates`!
- **Verification Gate**:
  - Verify `v2.5.0` draft release -> `latest.yml` check -> published release exists cleanly on BOTH `MBM-Quarry-ERP` (transition only) and `MBM-Quarry-ERP-updates`.
  - Confirm `v2.4.8` test client on spare Windows PC detects `v2.5.0` update via `electron-updater` and installs cleanly, after which `resources/app-update.yml` points to `MBM-Quarry-ERP-updates`.
- **Rollback / Safety Contingency**: `releaseType: "draft"` holds every release in draft until `latest.yml` and `.blockmap` pass verification.

#### Step P7.3 — Execute Stages 3 & 4 of `MBM-Quarry-ERP-updates` Privacy Split (Proof Update & Flip Private)
- **Dependencies / Prerequisites**: Step `P7.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `judahwilson-v/MBM-Quarry-ERP-updates` (Stage 3 proof release `v2.5.1`)
  - `judahwilson-v/MBM-Quarry-ERP` visibility setting (`public` -> `private`), plus `MBM-Owner-Dashboard` & `Mbm-android-app` visibility review.
- **Exact Technical Specification**:
  1. **Stage 3 (Proof Update on `MBM-Quarry-ERP-updates`)**: Remove the Stage-2 legacy dual-publish step from `.github/workflows/release.yml` so releases go **only** to `MBM-Quarry-ERP-updates`. Tag a no-op/patch proof release (`v2.5.1`) and verify a Windows client running `v2.5.0` automatically discovers, downloads, backs up (`VACUUM INTO`), and installs `v2.5.1` purely from `MBM-Quarry-ERP-updates`.
  2. **Stage 4 (Flip Source Repo Private)**: Once Stage 3 auto-update passes on the spare Windows PC, flip `judahwilson-v/MBM-Quarry-ERP` visibility from `public` to **`private`** in GitHub Repository Settings (and consider flipping `MBM-Owner-Dashboard` / `Mbm-android-app` private as well).
- **Verification Gate**:
  - Unauthenticated HTTP GET to `https://api.github.com/repos/judahwilson-v/MBM-Quarry-ERP` returns `404` (private).
  - Unauthenticated HTTP GET to `https://api.github.com/repos/judahwilson-v/MBM-Quarry-ERP-updates/releases/latest` returns `200` with `.exe`, `.blockmap`, and `latest.yml` (`0` source code files).
- **Rollback / Safety Contingency**: If any quarry workstation was still on `v2.4.8` when `MBM-Quarry-ERP` went private, run the `v2.5.1` NSIS installer directly once on that PC (`quarry.db` is preserved in `%APPDATA%`).

#### Step P7.4 — Palakkad Quarry PC Production Commissioning, Clean-Start Cutover, `EMP1`/`EMP2` Enrollment & Sign-Off
- **Dependencies / Prerequisites**: `R5-06`, `R5-07`, `R5-08`, Steps `P1.4`, `P2.6`, `P3.5`, `P6.2`, `P7.3`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Physical Palakkad Windows Quarry PC (`%APPDATA%\MBM Quarry V2\quarry.db`, `sync-credentials.enc`, printer)
  - Local `AppUser`, `AppMeta` (`worker_enrollment_completed`, `CONTROL_PRINCIPAL_KEY`, `website_approver_user:<uid>`, `"quarry_site_id"` = `"palakkad-main"`), `Material`, `Vehicle`
  - Live `MBM1` Supabase + `mbm-owner-dashboard.vercel.app`.
- **Exact Technical Specification**:
  1. **Pre-Cutover Backup & Clean-Start Data Truncation (`R5-06`, `GEMINI.md` compliant)**:
     - Confirm whether an older ERP DB exists on the Palakkad PC (`R4-07`): if yes, run `VACUUM INTO` / copy-backup before installing `v2.5.1`.
     - Take full pre-cutover SQLite backup (`VACUUM INTO`) and Supabase Postgres dump (`pg_dump`) of `MBM1` (capturing any `P6.2` E2E QA rows).
     - If `R5-06` elects Clean Start on existing dummy Supabase/desktop data, execute the **audited, additive-safe operational data cleanup script** (deleting only transactional/test rows from dummy/QA test runs while leaving `schema_migrations`, `supabase_migrations`, `website_approver_principals`, and `global_settings` intact — NEVER `prisma migrate reset` or dropping schemas).
  2. Install `v2.5.1` NSIS package from `MBM-Quarry-ERP-updates`.
  3. **Production First-Run Enrollment & Credential Commissioning (`P2.6` + `P3.5`)**:
     - Using the production First-Run Owner-Authorized Enrollment flow (`bootstrapFirstRunIdentity()` with the owner commissioning token), create the scrypt-hashed owner-authorized control principal (`AppMeta[CONTROL_PRINCIPAL_KEY]`), enroll `EMP1` (normal operator) and `EMP2` (absence cover) in `AppUser` (`006_worker_identity.ts`), persist `AppMeta["website_approver_user:<uid>"]` using the real UIDs for `JUDAH`/`VIJAI`/`AJAI` from Step `P1.4`, set `AppMeta["quarry_site_id"] = "palakkad-main"`, and close `worker_enrollment_completed = "true"`.
     - Provision `MBM_SYNC_*` (`mbm-desktop-sync@mbm.invalid`, password, `b255ddd9...`) into the DPAPI store (`%APPDATA%\MBM Quarry V2\sync-credentials.enc`, `P2.6`).
     - Load clean-start `defaultMaterials` (`R5-06`) + import the `99` unique vehicles from the private CSV locally via authenticated admin CSV import (or manual UI entry per `R5-06`, keeping private CSVs strictly out of git and installers), set Day-0 Opening Cash/Bank balance, and verify book/page series starting numbers (`sales.ts:119-171`).
  4. Verify `isIdentitySetupCompatibilityMode() === false`, confirm unauthorized calls without valid `sessionToken` fail closed, and verify live sync push/pull, Owner Dashboard visibility (`JUDAH`/`VIJAI`/`AJAI`), and physical slip/report printing on the quarry printer.
- **Verification Gate**:
  - Operator (`EMP1`) enters 1 test sale + 1 collection (and voids/cleans test if pre-Day-1) -> syncs to cloud -> appears on `mbm-owner-dashboard.vercel.app` -> prints cleanly -> backup `.sqlite` generated in `Documents\MBM-Backups`.
- **Rollback / Safety Contingency**: Pre-cutover backup `.sqlite` restores prior PC state within 2 minutes.

---

### Phase 8 — Android (`Mbm-android-app`) Deferred Remediation Track

*(Executed only after Stage 1 Desktop + Supabase + Owner Dashboard production launch is live and stable per `R5-10`.)*

#### Step P8.1 — Recover & Audit Private Nov 10 V4 Android Auth Source
- **Dependencies / Prerequisites**: `R4-05`, `R5-10`, Step `P5.3` (live Owner Dashboard `/api/owner/session` & `/api/owner/dashboard` running `7038ab0+`).
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Drive private archive `1-y_4Vzx5l-F1fYvQPG8fwmhSlrlIClRe` (SHA-256 `524953f0...`)
  - GitHub `judahwilson-v/Mbm-android-app` (`main` @ `8bb150d1`).
- **Exact Technical Specification**:
  1. Extract and diff the private Nov 10 V4 Android source against `Mbm-android-app @ 8bb150d1`.
  2. Remove the stale `repo_clone/` Next.js snapshot (`Mbm-android-app` root) and verify `applicationId`, Gradle dependencies (`compileSdk`/`targetSdk`), and API contracts against live `MBM-Owner-Dashboard` `/api/owner/session` (`POST`/`DELETE`) and `/api/owner/dashboard` (`GET`).
- **Verification Gate**:
  - Clean audit checklist mapping every `ANDROID-ANON` & `DashboardViewModel` defect against V4 code.
- **Rollback / Safety Contingency**: `Mbm-android-app` remains unshipped until Step `P8.3` passes.

#### Step P8.2 — Remediate `ANDROID-ANON`, Timezone/Currency/Error Handling & Placeholder UI
- **Dependencies / Prerequisites**: Step `P8.1`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - `Mbm-android-app`: `SupabaseClient.kt` (replace/retire), `DashboardViewModel.kt`, `MainActivity.kt`, `AndroidManifest.xml`, `build.gradle.kts`.
- **Exact Technical Specification**:
  1. **Eliminate `ANDROID-ANON`**: Delete hardcoded Supabase `ANON_KEY`, `BASE_URL` direct `rest/v1/*` endpoints, and `HttpLoggingInterceptor.Level.BODY` (`SupabaseClient.kt:62-114`). Route all network calls through `https://mbm-owner-dashboard.vercel.app/api/owner/session` and `/api/owner/dashboard` using Bearer tokens stored in Android Keystore / EncryptedSharedPreferences (`android:allowBackup="false"`).
  2. **Authentication & Session Lifecycle**: Add Owner Username/Password login screen (`JUDAH`, `VIJAI`, `AJAI`), token refresh on `401`, and explicit Logout calling `DELETE /api/owner/session`.
  3. **Fix Domain Math, Timezone, Currency & Error States (`DashboardViewModel.kt`)**:
     - Replace `Locale.US` `$` with `Locale("en", "IN")` `₹` formatting.
     - Use server-authoritative `Asia/Kolkata` metrics from `/api/owner/dashboard` instead of device-local `SimpleDateFormat` (`line 45`).
     - Replace `0.0` error fallbacks (`lines 101-102`) with explicit `Unavailable / Retry` UI states.
  4. **Remove Placeholders (`MainActivity.kt`)**: Remove static `"JW"` avatar (`line 228`), hardcoded `"Fuel Level Alert / Main Tank: 8%"` (`lines 468-475`), and wire or hide inert bottom navigation tabs (`Home`, `Assets`, `Reports`, `Settings`, `lines 505-548`), adding an `/approvals` owner decision screen backed by the Dashboard API if scoped for mobile.
- **Verification Gate**:
  - `./gradlew testDebugUnitTest lintDebug assembleRelease` succeeds with 0 errors.
  - Static grep confirms `0` occurrences of `ANON_KEY`, `slgkzhchczgvfhryejqu.supabase.co/rest/v1`, `Locale.US`, `Level.BODY`, or `"Main Tank: 8%"`.
- **Rollback / Safety Contingency**: Owners continue using `https://mbm-owner-dashboard.vercel.app` mobile web until APK passes `P8.3`.

#### Step P8.3 — Signed APK Build, Physical Android Device/Emulator QA & Release
- **Dependencies / Prerequisites**: `R4-07` (Android device/emulator & release keystore), Step `P8.2`.
- **Target Repo / Branch / Exact Files & Database Objects**:
  - Signed release `.apk`/`.aab` from `Mbm-android-app` (with `Mbm-android-app` flipped private or secrets excluded).
- **Exact Technical Specification**:
  1. Build signed release APK using owner-controlled keystore (never committed to git).
  2. Test on physical Android device / emulator across `JUDAH`, `VIJAI`, `AJAI` accounts: login, dashboard parity vs web `mbm-owner-dashboard.vercel.app`, airplane-mode unavailable state (no fake `₹0.00`), background/kill session persistence, and logout revocation.
- **Verification Gate**:
  - Device QA sign-off; parity check matches live desktop/web figures to the paise.
- **Rollback / Safety Contingency**: Revoke owner session or disable mobile API access server-side in `MBM-Owner-Dashboard` if needed.

---

## 7. Release-Readiness Acceptance Gate Checklist

Production launch at the **Palakkad Quarry** (`MBM-Quarry-ERP` + `MBM1` Supabase + `MBM-Owner-Dashboard`) is **GO** only when **every row** below is checked `PASS`:

| Gate # | Category | Mandatory Acceptance Criterion | Verifying Step(s) |
|---|---|---|---|
| **G-01** | **Drive & Repo Security** | Google Drive `BusinessPrivate` (`18uU1Y8A...`) returns non-`200` anonymously; expired Nov 10 GitHub PAT rotated; `MBM-Quarry-ERP` flipped private after `MBM-Quarry-ERP-updates` proof update. | `P0.1`, `P0.2`, `P7.3` |
| **G-02** | **`GEMINI.md` Compliance** | Zero schema resets, zero deleted migrations (`001`–`009`, `supabase/migrations/*`), zero renamed Prisma models/columns (existing `Float` money columns preserved per `F12`), zero lost user data; only additive migrations used. | `P0.5`, `P3.5`, `P3.7`, `P7.4` |
| **G-03** | **Codebase Reconciliation** | Local workspace reconciled onto `c881066` + verified Nov 16 11-file candidate (or fallback Nov 13 ZIP + Phase 3 implementations); zero stale `72dbe5c`-only regressions. | `P0.4`, `P0.5` |
| **G-04** | **R5 Policy Sign-Off** | All 10 `R5-01`..`R5-10` owner/accountant decisions formally ratified and implemented (or intentionally held fail-closed). | `P1.1`, `P3.5` |
| **G-05** | **Supabase `MBM1` Live & Hardened** | `503 PGRST002` resolved; `36/36` tables RLS enabled; `0` `anon` grants; `JUDAH`/`VIJAI`/`AJAI` provisioned in Auth + `website_approver_principals`; HTTP Allowed/Denied matrix 100% pass. | `P1.2`–`P1.5` |
| **G-06** | **No Bundled DB/Secrets/Vehicles** | `package.json` `extraResources` & `release-v2/win-unpacked/resources/` contain **0** `local.db`, **0** `.env*`, **0** hardcoded vehicle/party/employee arrays; `MBM_SYNC_*` stored via Windows DPAPI. | `P2.1`, `P2.4`, `P2.6`, `P7.1` |
| **G-07** | **Startup, Lifecycle & Backup Safety** | `desktop/main.js` removes initial-boot `local.db` copy (`249-261`), handles `'second-instance'`, awaits `nextProcess` quiescence on quit/restart, boots empty `%APPDATA%` via `verifySchemaSync` all-column gate + `WAL` (`$queryRawUnsafe`) / `busy_timeout=5000` / `connection_limit=1`, backs up via `VACUUM INTO` (with atomic WAL/SHM copy fallback on Factory Reset), and `/api/test` & `/api/test-sync` return `410`. | `P2.2`, `P2.3`, `P2.4`, `P2.5` |
| **G-08** | **Do-Not-Touch Preservation** | Book/slip auto-increment (`1..100`) + cross-table duplicate confirmation (`sales.ts:119-171`, `sales-entry-form.tsx`) AND `electron-updater` + `releaseType: "draft"` + `latest.yml` pipeline (`release.yml`) verified intact. | `P2.1`, `P2.2`, `P3.6`, `P7.2`, `P7.3` |
| **G-09** | **Domain, UI & Reporting Completeness** | Weighbridge bounded queue + negative-net rejection + atomic `FIRST_WEIGHT` guard pass; `FleetPage` fully functional (no placeholder); `ReportPage` Print View renders formatted A4 tables (no raw JSON); `getReportData` snapshot-consistent; `PartySummary` & `PartyCollectionPage` error handling verified. | `P3.1`–`P3.4` |
| **G-10** | **Unified CI & Test Suite** | `vitest.config.mts`, `package.json` `"test"`/`"verify:all"`, and `.github/workflows/ci.yml` pass `100%` (including `sync-completeness`, real-migration `001`–`009` path, `tsc`, `lint`, `prisma validate`, `phase1..7:verify`, `validate-build.js`). | `P4.1`–`P4.3` |
| **G-11** | **Owner Dashboard Live & Bridged** | `MBM-Owner-Dashboard @ 7038ab0+` deployed to `https://mbm-owner-dashboard.vercel.app` with `MBM_OWNER_LOGIN_BINDINGS`, `logout()` cookie cleanup, `/approvals`, `/api/owner/*`, and live Desktop <-> Supabase <-> Dashboard E2E roundtrip verified. | `P5.1`–`P5.3`, `P6.1`, `P6.2` |
| **G-12** | **Windows & Quarry Commissioning** | Clean spare Windows PC/VM QA (including `NODE_ENV=production` first-run enrollment & DPAPI bootstrap) + Palakkad quarry PC commissioning (`CONTROL_PRINCIPAL_KEY`, `EMP1`/`EMP2`, clean-start data, `99` vehicles, printer check) signed off; `Mbm-android-app` either deferred safely (`R5-10`) or Phase 8 verified. | `P7.1`, `P7.4`, `P8.1`–`P8.3` |
