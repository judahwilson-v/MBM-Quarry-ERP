---
type: reference
title: Engineering Rules
alias: ["Eng Rules", "Safety Protocol"]
tags:
  - engineering
  - safety
  - production
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# Production Safety & Escalation Protocol

This project is a production ERP system. Stability and data integrity are always more important than feature velocity.

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[WORKFLOW_DEBUG]] · [[WORKFLOW_FEATURE]] · [[WORKFLOW_RELEASE]] · [[MODULE_INDEX]] · [[BUSINESS_RULES]]

## Primary Responsibility

Assume you are the primary development model.

Your responsibility is to solve the problem yourself through investigation and engineering discipline.

Do not recommend another model simply because the task is difficult.

---

## Before Writing Code

For every non-trivial feature or bug fix:

1. Read `docs/handoff/AI_HANDOFF.md`, `docs/database/DATABASE_MAP.md`, `docs/REMEDIATION_PLAN_2026_11.md`, and relevant ADRs (`GEMINI.md` Context Retention Protocol).
2. Understand the current implementation across the active branch (`main` vs `repair/review-mbm-2026-11-10`).
3. Trace the full execution path.
4. Identify every affected file.
5. Explain the proposed solution.
6. Estimate regression risk.

Only after completing these steps may you modify code.

---

## Infrastructure Protection & `GEMINI.md` Invariants

The following are considered production-critical:

* Prisma schema (`prisma/schema.prisma`, `prisma/schema_pg.prisma`)
* Database migrations (`src/lib/migrations/definitions/*`, `supabase/migrations/*`)
* SQLite database (`quarry.db`) & WAL/backup lifecycle
* Sync engine & delivery gates (`src/lib/sync/*`)
* Electron packaging & lifecycle (`desktop/main.js`, `package.json` `build`)
* Authentication & identity (`src/lib/identity/*`, `src/app/actions/auth.ts`)
* Shared utilities & API contracts

**Non-Negotiable `GEMINI.md` Data Rules**:
1. **Never reset databases or delete migrations.** (`001`–`008`+ SQLite migrations and `supabase/migrations/*` are append-only.)
2. **Never recreate schemas.**
3. **Never rename Prisma models or database columns.** (Existing `Float` money columns stay `Float` per `F12`; enforce integer-paise arithmetic in code.)
4. **Never modify IDs or change relations** unless explicitly instructed and approved by the user.
5. **Always preserve existing user data.**
6. **Prefer additive migrations.** Backward compatibility across existing desktop SQLite DBs and cloud Postgres is mandatory.

**Protected Do-Not-Touch Behaviors**:
- **Book/Slip Entry Flow**: Preserve `getLastBookPage` / `checkDuplicateSaleBookNumber` (`src/app/actions/sales.ts:119-171`) and soft duplicate confirmation in `src/components/modules/sales-entry-form.tsx`.
- **Draft-First Auto-Updater**: Preserve `electron-updater` IPC channels (`desktop/main.js`), `"releaseType": "draft"` (`package.json:151-158`), and `.github/workflows/release.yml` draft pre-creation + `latest.yml` + `.blockmap` gates.

---

## Verified Build, Codegen & Test Entrypoints (Nov 2026)

### 1. Codegen & Build Pipeline (`package.json`)
- **Prebuild codegen**: `npm run prebuild` runs:
  `node scripts/stamp-version.js && node scripts/generate-sync-map.js && node scripts/generate-bootstrap-ddl.js && node scripts/generate-pg-schema.js && node scripts/generate-supabase-sql.js`
- **Mandatory post-schema/branch-switch command**: Always run `npm run prebuild && npx prisma generate` after switching branches or touching `prisma/schema.prisma` so generated DDL/sync artifacts (`src/lib/generated/bootstrap-ddl.json`, `src/lib/sync/sync-map.json`, `prisma/schema_pg.prisma`) match the active schema. Never carry stale generated files from `72dbe5c` onto `c881066+`.
- **Production build & package validation**:
  `npm run build` (`npm run prisma:generate && next build && node scripts/copy-prisma-engine.js`) followed by `node scripts/validate-build.js`.

### 2. Test & Verification Entrypoints (and Known CI Gaps)
- **Root Vitest (`vitest.config.mts`)**: Currently includes **only** `tests/schema-consistency.test.ts` and `tests/sync-completeness.test.ts`.
  - *Known local failure*: On uncommitted `v2.4.9` local workspace, `npx vitest run` currently fails on `tests/sync-completeness.test.ts:30` because `WeighbridgeTicket` was removed from `PULL_ORDER` / `DIRECT_PUSH_MODELS` in `src/lib/sync/sync-config.ts` without updating the test contract (`REMEDIATION_PLAN_2026_11` `P4.1`).
- **Root `npm test`**: Runs `vitest run && tsx tests/ledger-replay.test.ts && tsx tests/sync-config.test.ts && tsx tests/system-info.test.ts && tsx tests/dashboard-metrics.test.ts`.
- **Root `npm run verify:all`**: Runs `npx tsc --noEmit && npm run lint && npm test && npx prisma validate && npm run build`.
- **Phase verification scripts**: `npm run phase1:verify` through `npm run phase7:verify` (via `tsx scripts/test-phase*.ts`; `phase2:verify` uses `--offline`).
- **Isolated `tests/*/` Suites & Nov 16 Runner Gap**:
  - Repair branch `c881066` added 20+ isolated `tests/*/` subdirectories (e.g. `tests/sync-diagnostic/`, `tests/money-correctness/`, `tests/cashbook-shared/`, `tests/payment-mode-diagnostic/`, `tests/f08-tx-atomicity/`, `tests/iss-02-heading-refresh/`) plus standalone `tests/adversarial-weighbridge.test.ts`, `tests/weighbridge-race.test.ts`, `tests/challenger-kb025.test.ts`, `tests/m2-resilience-verification.test.ts` using per-folder `vitest.config.ts` or `runner.mjs`.
  - The Nov 16 unpublished 4-file test runner (`67` tests in `6` files) is **not yet committed** or wired into `package.json` / `.github/workflows/ci.yml`.
  - **`.github/workflows/ci.yml` gap**: Currently triggers only on `branches: [main]` and runs only `npm test` + `npm run build` — omitting `repair/**`, `npx tsc --noEmit`, `npm run lint`, `npx prisma validate`, `phase1:verify`–`phase7:verify`, `validate-build.js`, and the isolated `tests/*/` suites.
  - **Real-Migration Test Rule**: Never rely solely on `prisma db push` in tests; new/updated persistence suites must also test the real `001`–`008`+ `runMigrations()` path against a fresh SQLite database (`REMEDIATION_PLAN_2026_11` `P4.2`).

---

## Packaging, Credential & Privacy Hygiene Rules (Nov 2026)

1. **Zero Secrets or Databases in Git or Installers**:
   - **NEVER** commit, stage, or bundle `.env.production`, `.env.local`, `.env*`, `prisma/local.db`, `*.sqlite`, or private quarry CSVs/images in git or `package.json` `build.extraResources`.
   - `scripts/validate-build.js` must reject any build where `local.db` or `.env*` exists inside `extraResources` or `release-v2/win-unpacked/resources/`.
   - Runtime sync credentials (`MBM_SYNC_USERNAME`, `MBM_SYNC_PASSWORD`, `MBM_SYNC_USER_ID`) belong in workstation-local Windows DPAPI storage (`%APPDATA%\MBM Quarry V2\sync-credentials.enc` via `safeStorage`) or user-scoped environment variables (`P2.6`).
2. **Zero Hardcoded Private Master Data**:
   - `src/lib/bootstrap.ts` must keep `defaultParties`, `defaultVehicles`, `defaultEmployees`, and `defaultSuppliers` empty (`[]`). Never re-introduce real customer, employee, supplier, or vehicle plate lists into source code or public Drive folders.
3. **SQLite Connection & Transaction Re-Entrancy**:
   - `src/lib/prisma.ts` must enforce `PRAGMA journal_mode = WAL` (via `$queryRawUnsafe`, never `$executeRawUnsafe`), `PRAGMA busy_timeout = 5000`, `PRAGMA foreign_keys = ON`, and single-connection pooling (`?connection_limit=1`).
   - Inside `prisma.$transaction(async (tx) => ...)`, **all** queries must use `tx` exclusively — never call `getDb()` or `getPrisma()`, which deadlocks under `connection_limit=1`.
4. **Fail-Closed Audits & Error Sanitization**:
   - Never swallow `writeAuditEvent` errors as warnings on financial mutations/deletions; fail closed inside `$transaction` (`sales.ts:407-417` pattern).
   - Never return raw `error.stack` or SQL details from API routes or Server Actions (`sanitizeError()`).

---

## Experimentation Rules

Never use trial-and-error on production infrastructure.

Do not repeatedly edit files hoping one solution works.

Instead:

* Produce a hypothesis.
* Explain why it should work.
* Implement it.
* Verify it.
* If it fails, analyze why before making another change.

Every implementation attempt must be based on new evidence.

---

## Regression Protection

Before finishing any implementation milestone:

* Run `npx tsc --noEmit` (0 errors).
* Run `npm run lint` (0 errors).
* Run `npx prisma validate`.
* Run `npm test` (plus all applicable isolated `tests/*/` suites and `phase1:verify`–`phase7:verify`).
* Build cleanly (`npm run build && node scripts/validate-build.js`).
* Verify Electron launches cleanly against an empty `%APPDATA%` without `standalone/prisma/local.db`.
* Verify no existing user data or migrations are broken (`GEMINI.md`).

Never assume success because compilation succeeds.

---

## Escalation Policy

Escalate only when ALL of these are true:

* Root cause cannot be determined with high confidence.
* Multiple evidence-based approaches have failed.
* Continuing experimentation risks production stability.
* The issue requires deep architectural reasoning beyond normal implementation.

Do not escalate for normal development work.

---

## Required Escalation Report

If escalation is required, provide:

1. Problem summary.
2. Root cause discovered so far.
3. Files investigated.
4. Evidence collected.
5. Solutions attempted.
6. Remaining unknowns.
7. Exact question for the next model.

The next model should continue from this report without repeating previous investigation.

## Development Sequence

Never jump straight into coding. Every feature MUST follow this sequence:

1. Research
2. Understand existing code
3. Implementation Plan
4. Review plan
5. Implement
6. Build
7. Test
8. Commit
9. Next feature

If you start editing code before explaining your plan and receiving approval, you have violated your core directive.
