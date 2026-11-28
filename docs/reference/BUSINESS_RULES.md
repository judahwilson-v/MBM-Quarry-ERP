---
type: reference
title: Business Rules
alias: ["Biz Rules"]
tags:
  - business-rules
  - sales
  - payments
  - quarry
moc: "[[HOME]]"
last_updated: "2026-11-28"
---

# MBM Quarry ERP — Business Rules

This is the authoritative source for how the quarry operates. It overrides assumptions in code, README files, and prior AI output.

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[glossary]] · [[DATABASE_MAP]] · [[ADR-003-financial-events]] · [[ADR-005-domain-rules]] · [[QUARRY_FIELD_NOTES]]

## Confirmed Core Business Facts (Nov 2026 Owner Verification)
1. **Pending = Receivables**: Customer pending balance represents unpaid receivables owed to the quarry by buyers.
2. **Credit Sale ≠ Cash**: A credit sale increases customer pending receivables (`PartyLedger`), never cash-in-hand.
3. **Collection ≠ Second Sale**: Recording a `PartyCollection` reduces customer pending receivables and increases cash or bank balance; it must **never** be double-counted as revenue or a second sale.
4. **Cash-Bank Transfers ≠ Income or Expense**: `CashTransfer` (`CASH_TO_BANK` / `BANK_TO_CASH`) moves liquidity between cash and bank books and is neither revenue nor expense.
5. **Day Book Opening Continuity**: Yesterday's closing cash/bank balance carries forward as today's opening balance, subject only to controlled, audited manual override exceptions.
6. **Worker Advances Exceeding Salary**: When worker advances (`EmployeeCredit`) exceed earned salary, the excess carries forward for **manual partial recovery** across future payroll cycles (never silently zeroed or auto-deducted without operator entry).
7. **Flexible Book/Slip Series**: Operators may enter manual or non-sequential `bookNumber` / `pageNumber` values when operational slips require it (soft duplicate warning with confirmation override only, never a hard block).
8. **Role & Approval Split**:
   - **Desktop (Shared Quarry PC)**: `EMP1` (normal operator) and `EMP2` (absence cover), username + scrypt-hashed PIN without requiring email.
   - **Website / Mobile (Owners)**: `JUDAH`, `VIJAI`, `AJAI` (Supabase Auth + `website_approver_principals`).
   - **New Sales Require NO Approval**: Creating a new sale proceeds immediately on desktop; only post-entry edits/deletes require owner approval (`ChangeRequest`).

## Sales
- Vehicle selection drives quantity defaults from vehicle capacity rules (`companyBodyQty` vs `extraBodyQty`). The default is editable.
- Operators can toggle between `companyBodyQty` and `extraBodyQty` via the UI without triggering "custom quantity" warnings.
- If the user changes the quantity to a non-standard value, a `quantityReason` is captured.
- Material selection drives rate defaults (`ratePerCft` / unit price). Rate is editable.
- Payment supports split collection: **Cash**, **Bank**, and **GPay** simultaneously. Quick-pay buttons allow instant 1-click settlement for the full amount to any specific payment mode.
- Remaining unpaid amount (`finalAmount - paidTotal`) becomes **party credit / pending receivable** automatically — it is not cash-in-hand.
- Vehicle trip count increments by 1 (or `tripDelta`) per confirmed sale.
- **Physical Tracking (Do-Not-Touch Flow)**: Receipt `bookNumber` and `pageNumber` auto-increment (`1..100` rolling to `bookNumber + 1`, page `1`) across both `OutgoingSale` and `IncomingBoulder` (`src/app/actions/sales.ts:119-171`, `src/components/modules/sales-entry-form.tsx`). Duplicates across Sales and Incoming Boulder trigger a soft warning that can be overridden with operator confirmation.
- **No Owner Approval for New Sales**: Operators (`EMP1`/`EMP2`) record new sales directly; **edits and deletes** are governed by the `ChangeRequest` approval workflow (replacing retired legacy PIN `1177`).
- All mutations are audit-logged with verified actor attribution (`F10`).

## Boulder Purchases
- Separate register from sales — tracked as `IncomingBoulder`.
- Currently measured in `CFT` (`R5-05` **CONFIRMED** — see Unit Separation below; never auto-converted with `TONS`).
- Supports split payment model (`Cash` / `Bank` / `GPay` / `Credit`).
- Rock rate defaults to ₹26 per unit (overridable).
- Can include vehicle rent and combined payment flags.

## Party Credit (Receivables) & Collections
- Derived from credit sales: `credit = finalAmount - paidTotal`.
- Reduced when a `PartyCollection` is recorded (`Cash` / `Bank` / `GPay`), increasing cash or bank balance without generating new revenue.
- Party ledger (debit/credit/balance) is a running projection — never manually edited.
- **Over-Collection / Customer Advance (`R5-02` / `F08b` — Option B CONFIRMED, implemented `P3.3`/`P3.5`)**: Overpayments above outstanding receivables record explicit `customerAdvance` (`advanceAmount`) balances (e.g., `₹5,000` owed, `₹6,000` paid -> `₹0` outstanding, `₹1,000` advance) — never negative ordinary credit.

## Employee Credit & Payroll Advances
- Tracks employee advances (loans from quarry to employee), separate from party receivables.
- Has `expectedDueDate` and `status` (`pending` / `settled`).
- **Over-Salary Carry-Forward**: If advances exceed earned salary in a cycle, the remaining balance stays open for manual partial recovery in future cycles.

## Other Credit
- Miscellaneous receivables not tied to a party or employee.

## Expenses & Fuel Purchases
- Each expense/fuel purchase has: date, type, amount, payment mode (`CASH` / `BANK` / `GPAY` / `CREDIT`), and optional party/vehicle reference.
- Posts to Day Book using canonical `Asia/Kolkata` / UTC-midnight business-date mapping (`business-date.ts` on `c881066`).
- **Auth Gate (`ISS-12`)**: Edits require verified actor session (`requireActor`) and edit authorization on `c881066`.

## Cash-Bank Transfers (`CashTransfer`)
- Explicit `CASH_TO_BANK` and `BANK_TO_CASH` movements adjust cash-in-hand and bank balances inversely.
- Never classified as operational income or expense (`F07`).

## Day Book
- Yesterday's closing cash/bank balance is the default opening balance for the next business day (with audited manual override support for exceptions).
- Closing cash/bank balances derive from opening balance + cash/bank collections + cash/bank sales ± `CashTransfer` − cash/bank expenses − supplier `PartyPayment` (`payment-summary.ts` on `c881066`).
- Day Book entries come from domain transactions and adjustments — never manual ledger edits.

## Reporting
- Reports reuse stored business data and unified SQLite CTE projections (`party-summary.ts` & atomic `getReportData()` transaction).
- Reports must never invent new accounting rules.
- **Tax / GST Policy (`R5-04` / `F11` — PENDING ACCOUNTANT APPROVAL)**: `sales-engine.ts` retains the simple `5%` intra-state toggle (`2.5%` CGST + `2.5%` SGST). **Accountant confirmation is still required before production use** — never represent GST settings as legally verified until obtained.

## Sync & Data Retention
- Offline SQLite (`quarry.db`) is authoritative at all times.
- Cloud sync (Supabase `MBM1`) must never alter business history silently and enforces `quarry_site_id = 'palakkad-main'` (`verifyQuarrySiteLock()`).
- **Retention & Weekly Archival (`R5-01` / `F05` — CONFIRMED, implemented `P3.5`)**:
  - Weekly cleanup moves eligible ordinary sales off the main active screen into a 3-month accessible archive (`archivedAt`) without deleting financial records.
  - Owner-authorized permanent deletion after 3 months requires an explicit preview/confirmation of affected records and **never** runs automatically; customer credit ledgers, unpaid credit-linked sales, payments, advances, reversals, vehicle masters, and audit logs remain protected.

## Edit, Deletion & Authentication Policy (Retired `1177` & `RAID Mode`)
- **Hardcoded PIN `1177` Retired**: Legacy static PIN `1177` and plaintext `"8888"`/`"7711"` paths are retired (`F10`, `P3.5`). Desktop operators authenticate via per-user scrypt-hashed `AppUser` accounts (`EMP1`/`EMP2` on `006_worker_identity.ts`) with persistent SQLite failed-attempt lockouts and First-Run Owner-Authorized `/setup` commissioning.
- **Sale Edits, Refunds & Voids (`ChangeRequest` Approval Model — `R5-03` / `F06` CONFIRMED)**:
  - Creating new sales requires **no** owner approval.
  - Editing or deleting an existing sale creates a `ChangeRequest` (`007_change_requests.ts` + `008_change_request_fingerprint.ts`) reviewed by an owner (`JUDAH`, `VIJAI`, `AJAI`) via `/approvals` or owner-authorized control principal.
  - **Ratified `3a`/`3b`/`3c` Semantics (`P3.5`, Migration `009`)**: Edits update the sale on its **original date** and recalculate Day Book (`3a`); overpaid reductions record explicit `REFUND` vs `ADVANCE` (`3b`); approved deletions mark the sale **`VOID`** (`voidedAt`, `voidReason`, `voidChangeRequestId`) with accounting reversal preserving original rows & history (`3c`).
- **`RAID Mode (Bulk Purge)` Permanently Retired (`F03`)**: `purgeNonGstSales` returns an error and deletes 0 rows.
- **Employee vs Owner Approval Split (`R5-07`, `R5-08` — CONFIRMED, implemented `P3.5`)**:
  - `EMP1` / `EMP2` perform routine sales, collections, purchases, normal expenses, authorized party/vehicle selection, and routine same-day corrections without waiting for an owner.
  - Owner approval is required for sale deletes/voids, closed/previous-day corrections, high-value/backdated changes (owner-configurable threshold in `global_settings.high_value_approval_threshold`), opening cash/bank overrides, sensitive settings, backup restores, and future weighbridge ticket voids. `MBM_SYNC_*` credentials use Windows DPAPI only.

## Units, Seed Data & Launch Scope (`R5-05`, `R5-06`, `R5-09` — CONFIRMED)
- **Strict Unit Separation (`R5-05`)**: Current boulder purchases and aggregate sales operate in `CFT` with zero auto-conversion to `TONS`; future physical weighbridge integration will record `TONS` separately without estimating or converting units.
- **Default Materials & Clean Start (`R5-06`)**: Keep the 7 editable default materials (`6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`), onboard the `99` private vehicles via one-time authenticated CSV import (never in git/installers), and execute a backed-up, audited dummy-data cleanup before Palakkad go-live preserving schemas/migrations.
- **Single-Quarry Launch (`R5-09` / `T21`)**: Palakkad-only launch (`quarry_site_id = 'palakkad-main'` sync lock verified in `P3.7`); multi-quarry partitioning remains deferred post-launch.

## Derived Fields Policy
- If a derived value is stored (e.g., `finalAmount`, `paidTotal`, `DayBook` closing balances), its source fields and formula are documented.
- Stored derived fields are **convenience caches**, not authoritative inputs.
- Direct editing of derived fields is never allowed.
- Cached fields must be recalculated inside the same atomic transaction whenever their source fields change.
