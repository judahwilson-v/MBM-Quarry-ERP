---
type: adr
last_updated: 2026-11-26
status: SUPERSEDED_IN_PART (Phased Outbox Architecture & Nov 2026 Hardening)
---
# ADR-002: Sync Model Architecture & Transactional Outbox

## Context
Operating offline-first with a local SQLite database requires a mechanism to periodically synchronize data with a central cloud database (Supabase `MBM1`) to support backup parity, multi-device scenarios, and the separate Owner Dashboard.

The legacy sync model relied on CDC audit log triggers and timestamp cursors (`lastSyncedAt`). Under flaky network conditions and high transaction loads, this caused lost records, race conditions during auto-sync, and undesirable collision name mutations (e.g. `(Merge XXXX)`). Furthermore, November 2026 audits uncovered `ISS-03`–`ISS-05`, `ISS-07`, `ISS-09`, `F05` auto-purge hazards, `F09` incomplete cutover, `T21` single-site scoping gaps, and wide-open `anon` Supabase permissions (`supabase_sync_fix_RUNME.sql`).

## Decision
We evolved the synchronization model into an **ACID-Compliant Transactional Outbox Engine** paired with **Deny-Default Cloud Security** and **Fail-Closed Legacy Safety**:

1. **Transactional Outbox (`sync_outbox_events`)**:
   - Local mutations for migrated models record an immutable event in `sync_outbox_events` inside the primary SQLite `$transaction`.
   - Business data changes and outbox events succeed or fail together.

2. **Idempotent Cloud Ingestion (`apply_outbox_event` & `apply_party_outbox_event` RPCs)**:
   - Events are dispatched with a UUID primary key, hardware-anchored `deviceId`, entity type, operation, and JSON payload.
   - The cloud database deduplicates via `sync_event_inbox`. Per Nov 10 provider mutation `9hk`, both RPCs run as **`SECURITY INVOKER`** restricted to the technical sync user `mbm-desktop-sync@mbm.invalid` (`b255ddd9-244b-46b7-a34e-dcbd0d5066d9`) and reject `global_settings` / credential mutations.

3. **Domain Cutover Gate (`src/lib/sync/delivery-gate.ts`) & `F09` Current Posture**:
   - `src/lib/sync/cutover-manifest.ts` classifies **5** models as `MIGRATED` (`Party`, `Material`, `Employee`, `GlobalSettings`, `Vehicle`) and **24** models as `DEFERRED` (total 29 sync-config models).
   - **Verified Nov 2026 Posture (`F09`)**: `delivery-gate.ts` holds `_deliveryModes = {}` in memory with zero production callers to `setDeliveryMode()`, meaning **all 29 models default fail-closed to `"legacy"`** in production until live legacy sync, `P6.3` shadow reconciliation, and persistent DB-backed cutover flags are verified.

4. **Legacy Sync Cursor & Reconnect Hardening (`c881066`: `ISS-03`–`05`, `ISS-07`, `ISS-09`)**:
   - Held FK deletions (`recordSkippedTime`, `SAFETY_WINDOW_MS = 0`), failed `audit_logs` acks, `auditLog.findMany` read failures (`auditReadFailed`), and partial pull errors (`errorsList.length === 0` gate) pin cursors fail-closed so records are never silently skipped.
   - `src/lib/sync/legacy-pending.ts` (`findLegacyRowsAfter`, `isActiveOutboxEntity`) filters TEXT vs INTEGER `updated_at` timestamps chronologically and excludes parked non-cutover outbox rows; `reconnect-delivery.ts` + `app-shell.tsx` trigger `deliverPendingOnPoll` on reconnect.
   - `WeighbridgeTicket` sync exclusion from local uncommitted `v2.4.9` (`sync-config.ts`, failing `tests/sync-completeness.test.ts:30`) must be explicitly reconciled (`SYNC_EXCLUDED_MODELS` allowlist or restored sync) in `REMEDIATION_PLAN_2026_11` Step `P4.1`.

5. **Cloud Containment (`503 PGRST002`), Deny-Default RLS (`9gz`–`9hr`), & Q2 Approval Bridge**:
   - Supabase `MBM1` (`slgkzhchczgvfhryejqu`) currently returns **`503 PGRST002`** (`Enable Data API = false` from Nov 10 containment `9gn`, persisting Nov 12–13) and requires Dashboard verification (`P1.2`).
   - Direct SQL confirms `36/36` public tables have RLS enabled with `0` `anon` grants, `mbm-desktop-sync@mbm.invalid` has narrow access to 31 tables (excluding `roles`, `sync_state`, and `global_settings.admin_pin`/`delete_pin`), and Q2 bridge tables/RPCs (`website_change_requests`, `website_decision_intents`, `website_claim_decision`, `website_acknowledge_decision`) are committed on cloud while desktop `src/lib/website/provider-adapter.ts` & `decision-bridge.ts` remain unwired until `P6.1`.

6. **Sync Lease, Retired Operations & Retention Safety (`F05`)**:
   - `withSyncLease` prevents concurrent pushes, pulls, restores, and outbox dispatches from colliding.
   - `forcePushAllTables`, `resetSyncCursor`, and `resetSyncQueue` are permanently retired (`RETIRED_OPERATION`), and silent `(Merge XXXX)` renaming is eliminated.
   - `purgeOldSupabaseData()` and `purgeOldAuditLogs()` are paused fail-closed (`RETENTION_POLICY_REQUIRED`) until owner sign-off (`R5-01`).

7. **Safe Staged Restore Engine (`src/lib/sync/staged-restore.ts`)**:
   - Cloud restores populate an isolated `.stage.db` temporary database, verify foreign key integrity, create a `.bak` local backup, and execute an atomic 3-way swap (`restore-files.ts`).

## Consequences
- No silent cursor advancement or data loss from interrupted network connections or background sync races (`c881066`).
- Blast radius on cloud credentials is bounded to a single non-privileged sync identity (`mbm-desktop-sync@mbm.invalid`) with zero `anon` exposure.
- Runtime outbox cutover (`F09`), `T21` single-site lock (`quarry_site_id` in `P3.7`), and Q2 approval bridge wiring (`P6.1`) remain explicitly gated behind Supabase `503 PGRST002` recovery and E2E verification (`REMEDIATION_PLAN_2026_11`).
