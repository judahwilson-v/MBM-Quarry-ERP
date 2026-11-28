---
type: prd
title: Owner Dashboard PRD
tags:
  - prd
  - dashboard
  - planning
moc: "[[HOME]]"
last_updated: "2026-11-26"
---

# Owner Dashboard Web App — Product Requirements Document (PRD)

> **Related**: [[REMEDIATION_PLAN_2026_11]] · [[ADR-006-identity-approval-bridge-and-repo-split]] · [[IDEAS]] · [[ADR-004-desktop-packaging]] · [[DATABASE_MAP]] · [[DECISION_LOG]]

## 1. Overview & Live Deployment Status (Nov 2026)
The **MBM Owner Dashboard** (`judahwilson-v/MBM-Owner-Dashboard`) is a standalone Next.js web application for the quarry owners (`JUDAH`, `VIJAI`, `AJAI`). It connects to Supabase PostgreSQL (`MBM1` / `slgkzhchczgvfhryejqu`) to provide operational visibility, mobile API feeds, and **Q2 owner change-request approvals**.

**Architectural Revision (Nov 2026)**: Earlier drafts specified a "strictly read-only" portal with Email/Password login and a customer portal. That constraint is **superseded** on `repair/review-mbm-2026-11-10` (`7038ab0`):
- **Operational data remains read-only** via `5` `website_*` `security_barrier` views (`security_invoker=false`) — the dashboard never writes directly to `outgoing_sales`, `day_books`, or `ledger_entries`.
- **Q2 Approval Write-Back**: Owners can approve or reject desktop-submitted `ChangeRequest` edits/deletes via `/approvals` calling the Supabase RPC `submit_change_request_decision` (backed by `website_approval_requests`, `website_change_requests`, and `website_decision_intents`).
- **Mobile Bearer API**: Provides `/api/owner/session` (`POST`/`DELETE`) and `/api/owner/dashboard` (`GET`) for the native Android client (`Mbm-android-app` V4).
- **Customer Portal Closed**: `/customer/*` routes are closed (`/customer/dashboard` redirects to `/customer/login` displaying `"Customer portal not available"`).

> [!WARNING]
> **Current Production Gap (`cee3e40` vs `7038ab0`)**: As of **26 November 2026**, live `https://mbm-owner-dashboard.vercel.app` still serves **`main` @ `cee3e40`** (with `WS-01`–`WS-04` defects: `party_ledgers` typo, error->0 fallback, email login, unverified customer portal). Branch `repair/review-mbm-2026-11-10` (`7038ab0`) has auto-deploy disabled in `vercel.json` and is blocked from promotion until:
> 1. Supabase `503 PGRST002` (Data API OFF since Nov 10 containment) is resolved (`[[REMEDIATION_PLAN_2026_11]]` `P1.2`).
> 2. Owner Auth accounts (`VIJAI`, `AJAI`) and **3 active rows** in `public.website_approver_principals` (`JUDAH`, `VIJAI`, `AJAI`) are provisioned (`P1.4`).
> 3. Vercel env var `MBM_OWNER_LOGIN_BINDINGS` is configured (`P5.2`).
> 4. The 5 remaining minor code gaps on `7038ab0` (Section 6 below) are closed (`P5.1`).

---

## 2. Objectives
- Provide accurate, fail-closed financial and operational visibility (`Asia/Kolkata` timezone, `BigInt` 2-decimal paise arithmetic, explicit `status: 'unavailable'` on errors — never silent `₹0` fallbacks).
- Enforce strict owner-only authentication (`JUDAH`, `VIJAI`, `AJAI`) with zero service-role keys in Vercel runtime.
- Provide the remote `/approvals` decision queue for desktop sale edits/deletes (`ChangeRequest` Q2 bridge).
- Expose authenticated Bearer JSON endpoints (`/api/owner/session`, `/api/owner/dashboard`) so the Android app never embeds Supabase `ANON_KEY` or queries `rest/v1/*` tables directly (`ANDROID-ANON`).

---

## 3. Tech Stack
- **Framework**: Next.js (App Router, Server Components & Server Actions)
- **Database & Auth**: Supabase SDK (`@supabase/ssr`, `@supabase/supabase-js`) using `NEXT_PUBLIC_SUPABASE_ANON_KEY` + user JWTs (no `SUPABASE_SERVICE_ROLE_KEY`)
- **Styling**: Tailwind CSS + shadcn/ui
- **Hosting**: Vercel (`https://mbm-owner-dashboard.vercel.app`)

---

## 4. Authentication, Security & Q2 Approval Architecture (`7038ab0`)
- **Username Login (`JUDAH` / `VIJAI` / `AJAI`)**: Operators enter an owner username (`JUDAH`, `VIJAI`, `AJAI`) and password. Server logic resolves the bound email and `authUserId` from the `MBM_OWNER_LOGIN_BINDINGS` JSON environment variable, signs in via Supabase Auth, and validates an active row in `public.website_approver_principals`.
- **Scoped Logout (`logout()`)**: Clears `sb-<project>-auth-token*` cookies cleanly on sign-out.
- **No Base-Table Access (`9gz`–`9hr`)**: Under Nov 10 Supabase RLS hardening, owner JWTs can read ONLY the `5` `website_*` `security_barrier` views + `website_approval_requests` + own `website_approver_principals` row, and execute `submit_change_request_decision`. Direct `rest/v1/outgoing_sales` or `global_settings` access returns `401`/`403`.
- **Mobile Bearer Endpoints**:
  - `POST /api/owner/session`: Username/password login returning short-lived Bearer session metadata.
  - `DELETE /api/owner/session`: Session revocation/sign-out.
  - `GET /api/owner/dashboard`: Returns server-authoritative `Asia/Kolkata` metrics matching the web overview.

---

## 5. Core Features & Data Contracts (`7038ab0`)
- **5 `website_*` `security_barrier` Views (`security_invoker=false`)**: Bounded `20×500` pagination, `?q=` search filtering, canonical `day_books.business_date` bounds (`Asia/Kolkata`), and `BigInt` 2-decimal `moneySum` aggregation.
- **Fail-Closed `unavailable` State**: Any Supabase timeout, `503 PGRST002`, or view error renders explicit `"Unavailable"` banners rather than `0.00`.
- **Scope Disclaimers**: UI explicitly surfaces `"Latest 50 records only..."`, `"Not a profit calculation"`, and `"Cloud sync completeness is not verified here"`.
- **Q2 Approvals (`/approvals`)**: Lists pending `website_approval_requests` (`recordFingerprint`, requested field deltas, requester `EMP1`/`EMP2`) and records `APPROVED` / `REJECTED` intents via `submit_change_request_decision`.
- **Closed Customer Portal (`/customer/*`)**: Permanently disabled; redirects to `/customer/login` with `"Customer portal not available"`.

---

## 6. Remaining Gaps on `7038ab0` (Before `main` Promotion — `P5.1`)
1. **Identity Binding Check (`src/lib/approvals/identity.ts:7-10`)**: `websiteMembership()` queries `website_approver_principals` without also enforcing `ownerPrincipalAllows(user.id, membership)` against `MBM_OWNER_LOGIN_BINDINGS` (closing the gap between middleware and direct server-action calls).
2. **Hardcoded `CFT` / `Tons` Labels**: `src/app/page.tsx:49`, `src/app/sales/page.tsx:52,83`, and `src/app/boulder/page.tsx:48,67` hardcode `"CFT"` / `"Tons"` instead of reading projected `unit` from the views (`CREATE OR REPLACE VIEW`).
3. **JS Float Subtraction**: `src/app/page.tsx:23` computes `monthlyDifference = revenue - recordedExpenses` using JS floating-point arithmetic rather than `BigInt` 2-decimal paise subtraction.
4. **Unused `ERP_TABLES.partyLedger` Constant**: `src/lib/erp-read-contract.ts:2` retains `'party_ledger'` even though no `website_party_ledger` view exists in `Q2` SQL and `9gz` blocks direct table access.
5. **Stale Root `supabase_rls_setup.sql`**: Obsolete demo SQL (with `party_ledgers` typo and legacy phone login) remains at repo root and must be removed so it is never executed against `MBM1`.

---

## 7. Architecture & Data Flow

```mermaid
graph TD
    A[Quarry PC: Electron ERP] -->|Push / Q2 Bridge| B[(Supabase MBM1 Postgres)]
    B -->|5 website_* views + website_approval_requests| C[Owner Dashboard 7038ab0 on Vercel]
    C -->|submit_change_request_decision RPC| B
    B -->|website_claim_decision / ack| A
    C <-->|/api/owner/session & /api/owner/dashboard| E[Android App V4]
    C -->|Renders| D[Owners: JUDAH / VIJAI / AJAI]
```
