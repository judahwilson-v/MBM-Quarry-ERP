---
type: adr
last_updated: 2026-11-26
status: ACCEPTED_WITH_PENDING_EXECUTION
---
# ADR-006: Identity, Q2 Approval Bridge & Repository Privacy Split

## Context
November 2026 security audits (`ISS-12`, `F10`/`9bu`, `WS-01`–`WS-04`, `ANDROID-ANON`, and Drive/GitHub exposure reviews) revealed critical structural gaps across the baseline `v2.4.8` (`72dbe5c`) ecosystem:
1. All desktop mutations previously ran without verified actors (`role: "system"`), relying on hardcoded/plaintext `"8888"`/`"7711"` PINs in `global_settings` and unauthenticated diagnostic routes (`/api/test`, `/api/test-sync`).
2. Supabase had RLS disabled across 32+ tables with broad `anon` grants (`supabase_sync_fix_RUNME.sql`), while the public `Mbm-android-app` (`8bb150d1`) embedded `ANON_KEY` directly (`ANDROID-ANON`).
3. The public `MBM-Quarry-ERP` repository held `prisma/local.db`, `.env.production`, and 101 real vehicles in git history, and Google Drive `BusinessPrivate` (`18uU1Y8A...`) inherited public link access.
4. `repair/review-mbm-2026-11-10` (`c881066`) and `MBM-Owner-Dashboard` (`7038ab0`) introduced the scrypt identity schema (`006`–`008`) and Q2 approval bridge, **but** left critical execution gaps: `503 PGRST002` on Supabase, unprovisioned `VIJAI`/`AJAI`/`website_approver_principals`, unwired `decision-bridge.ts`/`provider-adapter.ts`, missing production first-run enrollment UI (`CONTROL_PRINCIPAL_KEY`), missing Windows DPAPI `MBM_SYNC_*` storage, and an unexecuted `MBM-Quarry-ERP-updates` repository split.

## Decision

### 1. Desktop Identity & First-Run Enrollment (`006_worker_identity`)
- **Workstation Accounts (`D-017`)**: Desktop counter staff authenticate via scrypt-hashed `AppUser` + `AuthSession` (`EMP1` normal, `EMP2` absence cover) with **zero email requirement**. Owners (`JUDAH`, `VIJAI`, `AJAI`) authenticate on Website/Mobile and do not require daily desktop logins or desktop SSO.
- **Fail-Closed Mutations (`F10`)**: Core server actions enforce `requireActor(sessionToken)` and `requireControlActor(sessionToken)` (`AppMeta[CONTROL_PRINCIPAL_KEY]`), with credential fields stripped from sync and audit payloads (`stripCredentialFields`).
- **Pending Execution (`P2.6`, `P3.5`, `P7.4`)**: Implement production-safe `bootstrapFirstRunIdentity()` + `/setup` commissioning flow (gated by a per-install one-time Electron bootstrap token so `isIdentitySetupCompatibilityMode()` stays `false` in production), persist failed auth lockouts in SQLite (replacing in-memory `auth.ts` Maps), retire `src/app/api/test/route.ts` (`410`), and eliminate legacy `"8888"`/`"7711"` default PIN bypasses.

### 2. Cloud Deny-Default Security & Q2 Approval Bridge (`9gz`–`9hr` + `7038ab0`)
- **Technical Sync Principal (`D-022`)**: Desktop cloud sync authenticates solely as `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) with narrow RLS policies across 31 tables and `SECURITY INVOKER` outbox RPCs (`apply_outbox_event`, `apply_party_outbox_event`).
- **Owner Portal & `MBM_OWNER_LOGIN_BINDINGS` (`D-012`)**: `MBM-Owner-Dashboard` (`7038ab0+`) authenticates `JUDAH`/`VIJAI`/`AJAI` using username -> email lookup backed by `MBM_OWNER_LOGIN_BINDINGS` (Vercel env var) AND active rows in `website_approver_principals (supabase_user_id, principal_id, display_name, active)` (`P5.1` aligns `websiteMembership()` with `ownerPrincipalAllows()`).
- **Q2 Approval Queue Bridge (`007`–`008` + `9hq`–`9hr`)**: New sales require no approval (`D-018`). Sale edits/deletes create local `ChangeRequest` rows with `recordFingerprint` (`008`), synced outbound to `website_change_requests`, reviewed by owners on `/approvals` via `website_approval_requests` + `submit_change_request_decision` (writing `website_decision_intents`), and claimed/acknowledged back on desktop via `website_claim_decision` / `website_acknowledge_decision` (`provider-adapter.ts` + `decision-bridge.ts`, wired in `P6.1`). Approved `DELETE` apply implements additive compensating void (`009_*`) once `R5-03` is ratified.

### 3. Windows Runtime `MBM_SYNC_*` DPAPI Store & `BusinessPrivate` Containment (`D-020`)
- Remove `prisma/local.db` and `.env.production` from `package.json` `extraResources` and `desktop/main.js` (`P2.1`–`P2.2`).
- Store `MBM_SYNC_USERNAME`, `MBM_SYNC_PASSWORD`, and `MBM_SYNC_USER_ID` at runtime via Electron `safeStorage` (Windows DPAPI) in `%APPDATA%\MBM Quarry V2\sync-credentials.enc` (`P2.6`).
- Immediately remove public link inheritance on Google Drive `BusinessPrivate` (`18uU1Y8A...`, `P0.1`) and never bundle the 99 private vehicles in git or installers.

### 4. 4-Stage `MBM-Quarry-ERP-updates` Repository Split & Rollout Priority (`D-023`, `D-024`)
- Preserve `electron-updater` and `"releaseType": "draft"` in `release.yml` (`D-019`), and execute the 4-stage split (`P7.2`–`P7.3`): create public artifact-only `MBM-Quarry-ERP-updates` -> dual-publish transition `v2.5.0` -> proof auto-update `v2.5.1` -> flip `MBM-Quarry-ERP` private.
- Prioritize Desktop ERP + Supabase + Owner Dashboard (`Stage 1`), deferring `Mbm-android-app` (`Stage 2` / `Phase 8`) until private V4 native auth replaces `8bb150d1` `ANDROID-ANON`.

## Consequences
- Resolves credential exposure, unauthenticated mutations, and public source/fleet leaks while maintaining 100% offline desktop autonomy and zero-touch `electron-updater` upgrades.
- Requires completing `REMEDIATION_PLAN_2026_11` Phases `0`–`7` (`P0.1` Drive lockdown, `P1.2`–`P1.5` Supabase recovery & owner provisioning, `P2.6`/`P3.5` DPAPI & first-run enrollment, `P5` Dashboard deploy, `P6` E2E bridge wiring, `P7` NSIS QA & repo split) before `ACCEPTED` status becomes `IMPLEMENTED`.
