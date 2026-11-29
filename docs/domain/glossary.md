---
type: reference
last_updated: "2026-11-26"
---

# Domain Glossary

This document defines authoritative semantic terminology and mathematical invariants for all core business entities.

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[BUSINESS_RULES]] · [[DATABASE_MAP]] · [[VARIABLE_MAP]] · [[ADR-003-financial-events]]

## Party
A customer or vendor who transacts with the quarry. Identified by `partyId` (UUID) and `partyName` (string). Buyers accumulate pending receivables through unpaid credit sales; suppliers track payables via `IncomingBoulder` and `PartyPayment`.

## Pending (Customer Receivables)
The unpaid balance owed **to** the quarry by a buyer (`finalAmount - paidTotal` across credit sales, reduced by `PartyCollection` receipts).
- A credit sale increases `Pending` receivables — it is **never** cash-in-hand.
- Collecting `Pending` reduces receivables and increases cash or bank balance — it is **never** counted as a second sale.

## PartyCredit *(Legacy Model vs Reporting Bug & `F08b` Policy)*
- **Concept**: Historical term for credit extended to a customer (`remainingCredit = finalAmount - paidTotal`) and reduced by `PartyCollection` records.
- **Schema / Code Reality (Nov 2026)**: The `PartyCredit` Prisma table is **unused** by the active `PartyLedger` projection (`credit/list/page.tsx` mounts `<PartyLedgerPage />`, leaving `PartyCreditPage` as unmounted legacy). On `72dbe5c` and `c881066`, `getReportData()` subtracted `partyCredit - partyCollection` (producing false negative balances like `-17.50`), and `listPartyCollectionSummary()` omitted `totalCredit`/`collected` (`NaN` in Excel). The unpublished Nov 16 candidate replaces this with a single-CTE SQL summary (`src/lib/domain/ledger/party-summary.ts`).
- **Open Over-Collection Policy (`F08b` / `R5-02`)**: `savePartyCollection` does not yet block `totalAmount > outstanding` in code; pending owner sign-off between Option A (strict block — recommended) and Option B (explicit `"Customer Advance"`).

## Vehicle
A truck or transport vehicle registered for hauling material. Has `vehicleNumber` (plate number), `companyBodyQty` (standard capacity in CFT), and `extraBodyQty` (extended capacity with side boards). Trip count increments by 1 (or `tripDelta`) per confirmed sale. *(Note: private quarry vehicle plates are never committed to source code or installers.)*

## Material
A quarry product (e.g., `6 MM`, `12 MM`, `20 MM`, `40 MM`, `DUST`, `MSAND`, `GSB`). Has `materialName` and `ratePerCft` (price per cubic foot). Rate is the default for sales and is overridable in the sale form.

## Sale (`OutgoingSale`)
A transaction where crushed material is sold to a party via a vehicle. Key fields: `saleDate`, `serialNumber`, `bookNumber`, `pageNumber`, `qty` (`CFT`), `ratePerCft`, `finalAmount`. Payment supports split collection: Cash + Bank + GPay simultaneously (`paidTotal = cashPaid + bankPaid + gPayPaid`). Remaining unpaid amount (`remainingCredit = finalAmount - paidTotal`) becomes customer pending receivables. Current `sales-engine.ts` applies flat 5% GST (2.5% SGST + 2.5% CGST) when `gstEnabled` is true (pending `R5-04` / `F11` accountant sign-off).

## FinancialEvent *(Immutability Nuance — `F04`)*
A monetary event record created inside the same SQLite transaction as the business mutation, carrying `eventId` (UUID), `correlationId`, `schemaVersion`, and JSON payload.
- **Intended Invariant**: Events are immutable facts — corrections append compensating events (`SALE_CORRECTED` with `supersedesEventId`, or additive `SALE_VOIDED` per `R5-03`).
- **Nov 2026 Nuance (`F04`, `ISS-11`)**: `ChangeRequest` sale approvals on `c881066` append `SALE_CORRECTED`, **but** `expenses.ts` and `fuel.ts` still mutate/delete `FinancialEvent` rows directly (pending `P3.5`), and `Expense.sourceEventId` uses a separate mirror UUID space from `FinancialEvent.eventId`.

## ChangeRequest *(Added `007_change_requests.ts` / `008_change_request_fingerprint.ts` on `c881066`)*
An owner-approval workflow record required when a desktop operator (`EMP1`/`EMP2`) requests an **edit** or **delete** on an existing sale (creating new sales requires **no** approval). Carries `recordFingerprint` (`008`) to detect stale edits/forks fail-closed and syncs with the Owner Dashboard `/approvals` queue (`website_change_requests` / `submit_change_request_decision`). Approved `DELETE` apply currently refuses execution (`"This operation is not implemented"`) pending `R5-03` (`F06`) sign-off for compensating `SALE_VOIDED`.

## AppUser *(Added `006_worker_identity.ts` on `c881066`)*
A desktop worker identity (`EMP1` normal operator, `EMP2` absence cover) authenticated via username and scrypt-hashed PIN (`AuthSession`), replacing retired plaintext PIN `1177` (and `72dbe5c` default `"8888"`/`"7711"` PINs). Production First-Run Owner-Authorized Enrollment UI/action is pending `P3.5`.

## CashTransfer
An explicit liquidity movement between the quarry's cash box and bank account (`CASH_TO_BANK` or `BANK_TO_CASH`). Adjusts cash and bank balances inversely inside `DayBook` (`payment-summary.ts`) and is **never** counted as operational income or expense (`F07`).

## IncomingBoulder
A purchase of raw boulders from a supplier measured in `TONS`. Separate register from `OutgoingSale` (`CFT`), supporting split payments (`Cash`/`Bank`/`GPay`/`Credit`). Default rock rate: ₹26/unit (overridable). Never auto-converted with `CFT` stock (`R5-05`).

## DayBook
Daily accounting record keyed by canonical UTC-midnight `businessDate` (`business-date.ts` on `c881066`). Yesterday's closing cash/bank balance carries forward as today's opening balance (subject to audited manual override exceptions). Closing cash/bank balances derive from opening balance + cash/bank collections + cash/bank sales ± `CashTransfer` − cash/bank expenses − supplier `PartyPayment` (`ISS-01`, `F07`).

## WeighbridgeTicket
A weighment record (`INCOMING` or `OUTGOING`) tracking first/second weights (`FIRST_WEIGHT` -> `COMPLETED` / `VOID`).
- **Retired Legacy Offset**: The old `+900000` remote collision offset is **retired** per `[[ADR-002-sync-model]]`; tickets use UUID primary keys and server/queue sequence allocation (`P3.1`).

## LedgerEntry
A projection from `FinancialEvent` recording `cashAmount`, `bankAmount`, `gPayAmount`, `creditAmount`, and `totalAmount`. Disposable and rebuildable from events.

## Expense
A quarry operating expense (date, type, amount, payment mode `CASH`/`BANK`/`GPAY`/`CREDIT`, optional party/vehicle reference) that posts to `DayBook` (`DayBookExpenseEntry`).

## EmployeeCredit
Tracks worker advances (loans from quarry to employee), separate from party receivables. Has `expectedDueDate` and `status` (`pending`/`settled`). When advances exceed earned salary, the excess carries forward for **manual partial recovery** across future payroll cycles.
