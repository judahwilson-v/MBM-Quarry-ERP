---
type: adr
last_updated: 2026-11-26
---
# ADR-005: Domain Rules and Constraints

## Context
As the MBM Quarry ERP evolved toward production launch at Palakkad, November 2026 audits (`ISS-01`–`ISS-12`, `F03`–`F14`, `T21`) revealed that shared hardcoded counter PINs (`1177` / `8888` / `7711`), bulk non-GST purge (`RAID Mode`), silent unit/date mismatches, and guessed accounting behaviors posed severe operational and audit risks.

## Decision
We enforce the following updated domain rules and safety gates:

- **D-007: Legacy Field Preservation During Migration (`GEMINI.md`)**:
  - Existing model names, column names (including `Float` money columns per `F12`), IDs, and relations are never renamed, reset, or dropped; schema evolution uses strictly additive migrations (`001`–`008`, planned `009+`).
- **D-008: Business Logic Layering & Integer-Paise Math**:
  - Core business rules reside strictly in `src/lib/domain/*`, `src/lib/sales-engine.ts`, and `src/app/actions/*`. Money calculations use integer-paise discipline (`Math.round(val * 100)`) and canonical `business-date.ts` `Asia/Kolkata` date keys (`ISS-08`).
- **D-009: Phase Discipline**:
  - Phases execute strictly in order (`REMEDIATION_PLAN_2026_11` Phases `0`–`8`), with speculative ideas deferred to [[IDEAS]].
- **D-010 *(Superseded)* -> D-017 & D-018: Per-User Identity & `ChangeRequest` Approval Split**:
  - Static PIN `1177` is retired, and legacy `"8888"`/`"7711"` paths are targeted for full retirement (`P3.5`).
  - Counter operators (`EMP1`, `EMP2`) authenticate via scrypt-hashed `AppUser`/`AuthSession` (`006_worker_identity`). **New sales require no owner approval**; post-entry sale edits/deletes require queued owner approval (`ChangeRequest`, `007_change_requests` + `008_change_request_fingerprint`).
- **D-015 *(Retired)*: Bulk Purge (`RAID Mode` / `purgeNonGstSales`) Permanently Disabled (`F03`)**:
  - `purgeNonGstSales` is retired and fails closed with zero rows deleted.
- **D-016: Explicit Multi-Body Vehicle Capacity & Confirmed Book/Slip Flow (`D-019`)**:
  - Vehicles persist `companyBodyQty` and `extraBodyQty`. The automatic `bookNumber`/`pageNumber` increment (`1..100` rollover) across `outgoingSale` and `incomingBoulder` with manual override + soft duplicate confirmation (`sales.ts:119-171`) is **protected (`do-not-touch`)**.
- **D-021: Fail-Closed Policy Gates (`R5-01`–`R5-05`) & Single-Quarry Launch Scope (`D-025` / `T21`)**:
  - Strict separation of `TONS` (boulder purchases) and `CFT` (crushed sales, `61ad321`).
  - Automatic cloud/local retention purges (`F05`), over-collection semantics (`F08b`), approved `DELETE` void apply & refund mechanics (`F06`), GST/HSN expansion (`F11`), and multi-quarry (`T21`) remain fail-closed until explicitly ratified under `REMEDIATION_PLAN_2026_11` §4 (`P1.1`).

## Consequences
- Financial, inventory, and Day Book invariants remain auditable and aligned with confirmed owner accounting facts (`Pending` = receivables, credit sale != cash, collection != second sale, cash-bank transfers != income/expense, worker advances > salary carry forward for manual partial recovery).
- No destructive bulk purge or unapproved silent sale mutation can bypass audit history.
- Policy-dependent behaviors cannot drift ahead of explicit owner/accountant sign-off.

## Immutability Rules
- UI components must never embed business rules or bypass server-side `requireActor` / `ChangeRequest` checks.
- `RAID Mode` / `purgeNonGstSales` must never be re-enabled.
- Book/slip non-sequential entry override (soft warning only) and `GEMINI.md` additive-only database rules must always be preserved.
