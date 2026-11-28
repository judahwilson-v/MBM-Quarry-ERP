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
last_updated: "2026-11-26"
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
- Measured in `TONS` (see open `R5-05` rule below — never auto-converted with `CFT` sales).
- Supports split payment model (`Cash` / `Bank` / `GPay` / `Credit`).
- Rock rate defaults to ₹26 per unit (overridable).
- Can include vehicle rent and combined payment flags.

## Party Credit (Receivables) & Collections
- Derived from credit sales: `credit = finalAmount - paidTotal`.
- Reduced when a `PartyCollection` is recorded (`Cash` / `Bank` / `GPay`), increasing cash or bank balance without generating new revenue.
- Party ledger (debit/credit/balance) is a running projection — never manually edited.
- **Open Policy Gate (`R5-02` / `F08b`)**: `savePartyCollection` does not yet enforce `totalAmount <= outstanding` in code. **Pending owner decision**: Option A (strict block on over-collection — recommended default) vs Option B (explicit `"Customer Advance"` flow).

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
- Reports reuse stored business data and unified SQLite CTE projections (`party-summary.ts` in Nov 16 candidate).
- Reports must never invent new accounting rules.
- **Open Policy Gate (`R5-04` / `F11`)**: `sales-engine.ts` currently hardcodes a flat `5%` GST (`2.5%` CGST + `2.5%` SGST) when `gstEnabled` is true. **Pending accountant/owner sign-off**: keep simple 5% intra-state toggle with disclaimer vs additive per-material HSN/GST & IGST support.

## Sync & Data Retention
- Offline SQLite (`quarry.db`) is authoritative at all times.
- Cloud sync (Supabase `MBM1`) must never alter business history silently.
- **Open Policy Gate (`R5-01` / `F05`)**: Automatic cloud purge (`purgeOldSupabaseData()` 3d/30d) and local `purgeOldAuditLogs()` are **paused fail-closed** (`RETENTION_POLICY_REQUIRED`) on `c881066`. **Pending owner decision**: Option A (retain indefinitely) vs Option B (archive-before-prune by financial year).

## Edit, Deletion & Authentication Policy (Retired `1177` & `RAID Mode`)
- **Hardcoded PIN `1177` Retired**: Legacy static PIN `1177` (and `72dbe5c` default `"8888"`/`"7711"` PINs) are **retired**. Desktop operators authenticate via per-user scrypt-hashed `AppUser` accounts (`EMP1`/`EMP2` on `006_worker_identity.ts`), while production First-Run Owner-Authorized Enrollment + persistent lockout (`F10`) are slated for remediation (`[[REMEDIATION_PLAN_2026_11]]` `P2.6`/`P3.5`).
- **Sale Edits & Deletes (`ChangeRequest` Approval Model)**:
  - Creating new sales requires **no** owner approval.
  - Editing or deleting an existing sale creates a `ChangeRequest` (`007_change_requests.ts` + `008_change_request_fingerprint.ts`) reviewed by an owner (`JUDAH`, `VIJAI`, `AJAI`) via the Owner Dashboard `/approvals` queue (`submit_change_request_decision`) or owner-authorized control principal.
  - **Open Policy Gate (`R5-03` / `F06`)**: Approved `DELETE` requests currently refuse apply (`"This operation is not implemented"`), and overpaid sale edit/refund vs original-day/today-dated adjustment semantics require owner sign-off (Option A recommended: additive compensating `SALE_VOIDED` void preserving `GEMINI.md` & `F04` immutability).
- **`RAID Mode (Bulk Purge)` Permanently Retired (`F03`)**: `purgeNonGstSales` was an un-audited bulk destruction hazard on `72dbe5c` and is **permanently retired** on `c881066` (returns error, deletes 0 rows).
- **Open Policy Gate (`R5-07` / `F10`)**: Pending owner confirmation on whether edits/deletes of collections, expenses, fuel, and boulder purchases also require `ChangeRequest` approval vs PIN-gated audit, and which roles may override opening cash/bank balances, void weighbridge tickets, or restore backups.

## Units, Seed Data & Launch Scope Gates (`R5-05`, `R5-06`, `R5-09`)
- **Units (`R5-05`)**: `61ad321` preserves `CFT` on sales and rejects mixed `TONS`/`CFT` stock mutations. **Pending owner decision**: keep strict unit separation (`TONS` raw boulders vs `CFT` crushed aggregates — recommended) vs explicit material yield conversion factor.
- **Default Materials & Clean Start (`R5-06`)**: Private quarry lists (101 vehicles, 24 parties, 15 employees, 2 suppliers) are emptied from code (`c881066` / Nov 13 ZIP). **Pending owner decision**: (a) keep the 7 default Palakkad materials (`6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`) vs start with 0 materials; (b) import the 99 private vehicles locally via authenticated CSV vs manual entry; (c) execute an audited pre-launch operational dummy-data cleanup (preserving migrations per `GEMINI.md`).
- **Single-Quarry Scope (`R5-09` / `T21`)**: Pending confirmation of single-quarry Palakkad v2.5 launch with site-lock guard (`quarry_site_id = "palakkad-main"`) before multi-quarry `quarry_id` isolation in a post-launch milestone.

## Derived Fields Policy
- If a derived value is stored (e.g., `finalAmount`, `paidTotal`, `DayBook` closing balances), its source fields and formula are documented.
- Stored derived fields are **convenience caches**, not authoritative inputs.
- Direct editing of derived fields is never allowed.
- Cached fields must be recalculated inside the same atomic transaction whenever their source fields change.
