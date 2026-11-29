---
type: checkpoint
title: "Session C Checkpoint — 28 Nov 2026 23:54 IST"
created: "2026-11-28T23:54:00+05:30"
resumable: true
---

# MBM Quarry ERP — Resumption Checkpoint (28 Nov 2026, Session C)

> **For the next AI agent**: Read this file FIRST, then `AI_HANDOFF.md` for full project state. This checkpoint contains everything needed to resume work without loss.

## Git State

| Repo | Branch | Commit | Status |
|------|--------|--------|--------|
| `MBM-Quarry-ERP` | `remediation/v2.5-release-prep` | `f060d59` | Pushed, **CI GREEN** (run `46175164993`) |
| `MBM-Owner-Dashboard` | `main` | `1e67e34` (squash merge from `repair/review-mbm-2026-11-10` PR #1) | Merged, **Vercel deployed & live** |
| `MBM-Quarry-ERP-updates` | `main` | (auto-init README) | Created, empty (artifacts-only repo) |

**Local workspace**: `E:\project\MBM1` = clean, on `remediation/v2.5-release-prep` @ `f060d59`
**Dashboard workspace**: `E:\project\mbm-dashboard` = on `repair/review-mbm-2026-11-10` @ `1686d58` (merged to main on GitHub)

## Credentials & Access

| Resource | Credential | Notes |
|----------|-----------|-------|
| GitHub PAT | `ghp_eEMY...bQMZ2` (classic full-admin for `judahwilson-v`) | **Must rotate after remediation.** Stored in user's chat history. |
| Supabase Project | `slgkzhchczgvfhryejqu` | Direct pooler URL in `E:\project\MBM1\.env` (host unreachable from sandbox; use REST API or browser SQL Editor) |
| Supabase Anon Key | `eyJhbGciOiJIUzI1NiIs...V05s` | Full key in `.env` |
| Supabase URL | `https://slgkzhchczgvfhryejqu.supabase.co` | |
| Vercel Project | `judahvijai-8414s-projects/mbm-owner-dashboard` | Hobby plan, auto-deploys on `main` |
| MinGit | `C:\Users\User\AppData\Local\MinGit\cmd` | Must add to PATH: `$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"` |
| PowerShell | Use `cmd /c "npm ..."` or direct PS | `&&` not supported; npm.ps1 blocked by ExecutionPolicy |

### Supabase Auth Users (ALL CONFIRMED)

| UID | Email | Role | Password | Notes |
|-----|-------|------|----------|-------|
| `be314394-5b09-430a-b1cb-27293348d852` | `judahvijai@gmail.com` | Owner (JUDAH) | Unknown to agent | Confirmed `2026-08-14` |
| `5eeee6b2-81f6-47c8-9bfa-8e3c011c94ea` | `vijai@mbm.com` | Owner (VIJAI) | `MbmVijai@2026!` | Changed from `654321` this session |
| `d64f3905-96de-4b31-b7f4-b5562262351f` | `ajai@mbm.com` | Owner (AJAI) | Unknown to agent | Confirmed `2026-11-28` |
| `b255ddd9-244b-46b7-a34e-dcbd0d5066d9` | `mbm-desktop-sync@mbm.invalid` | Desktop sync | **PASSWORD NOT YET SET** — run SQL below | Technical sync user, no approver membership |

### Vercel Environment Variables (ALL VERIFIED via OTP)

| Key | Production | Preview | Verified |
|-----|-----------|---------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://slgkzhchczgvfhryejqu.supabase.co` | Same | ✅ OTP verified |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Set (Updated Jun 28) | Same | Present |
| `MBM_OWNER_LOGIN_BINDINGS` | Exact 3-owner JSON ✅ | Same | ✅ OTP verified |
| `SUPABASE_SERVICE_ROLE_KEY` | ABSENT ✅ | ABSENT | Confirmed absent |

### GitHub Secrets

| Repo | Secret | Value | Purpose |
|------|--------|-------|---------|
| `MBM-Quarry-ERP` | `UPDATES_REPO_TOKEN` | Same PAT (redacted) | Cross-repo release publishing to `MBM-Quarry-ERP-updates` |

## Completed Phases (28 Nov sessions A+B+C)

| Phase | Status | Key Evidence |
|-------|--------|-------------|
| P0.1–P0.5 | ✅ DONE | Drive locked, PAT verified, branches reconciled |
| P1.1 | ✅ DONE | All 10 R5 decisions ratified |
| P1.2 | ✅ DONE | Data API ON, anon blocked 401/403 on 36 tables + 6 views + 6 RPCs |
| P1.3 | ✅ DONE | Phase 3 SQL applied, `quarry_site_id = 'palakkad-main'`, column ACLs |
| P1.4 | ✅ DONE | All 4 auth users confirmed, 3 principals in `website_approver_principals` |
| P1.5 | ✅ DONE | Anon 100% denied; Owner JWT (vijai/ajai) login+access verified; `global_settings` column ACL 403 |
| Phase 2 | ✅ CODE VERIFIED | Packaging, WAL, DPAPI, commissioning — 72 files / 437 tests |
| Phase 3 | ✅ CODE VERIFIED | Policy, financial, fleet, site lock — all tests pass |
| Phase 4 | ✅ CODE VERIFIED | CI green (run `46175164993`), `verify:all` passes |
| P5.1 | ✅ DONE | Dashboard code fixed, tests pass (26+16+19) |
| P5.2 | ✅ DONE | Vercel env vars set + Production verified via Gmail OTP |
| P5.3 | ✅ DONE | PR #1 merged, Vercel deployed, live at `mbm-owner-dashboard.vercel.app` |
| P6.1 | ✅ CODE VERIFIED | Bridge wired, 45/45 tests, `MBM_WEBSITE_BRIDGE_ENABLED` gate |
| P7.2 Stage 1 | ✅ DONE | `MBM-Quarry-ERP-updates` repo created |
| P7.2 Stage 2 | ✅ DONE | `package.json` → updates repo, `release.yml` dual-publish, `UPDATES_REPO_TOKEN` secret |

## Remaining Work (Priority Order)

### 1. Set mbm-desktop-sync password (IMMEDIATE — run in Supabase SQL Editor)

```sql
UPDATE auth.users 
SET encrypted_password = crypt('MbmSync@2026!secure', gen_salt('bf'))
WHERE id = 'b255ddd9-244b-46b7-a34e-dcbd0d5066d9' AND email = 'mbm-desktop-sync@mbm.invalid';
```
Then verify: `SELECT id, email, encrypted_password IS NOT NULL as has_password FROM auth.users WHERE email = 'mbm-desktop-sync@mbm.invalid';`

### 2. P6.2 — Live Desktop ↔ Supabase ↔ Dashboard E2E Test
- **Requires**: Running desktop ERP (Electron), `mbm-desktop-sync@mbm.invalid` password (`MbmSync@2026!secure` — just set)
- **What to test**: Offline write → reconnect sync → verify on Dashboard; cursor/retry invariants; approval roundtrip (EMP1 submits, VIJAI approves on Dashboard, desktop claims+applies); void roundtrip; self-approval refused
- **Can be done on**: The current machine if ERP can be built (`npm run electron:build-win` then run from `release-v2/win-unpacked/`)

### 3. P6.3 — Validate F09 Shadow Outbox (`phase4:verify`–`phase6:verify`)
- Just run `npm run phase4:verify; npm run phase5:verify; npm run phase6:verify` — should already pass

### 4. P7.1 — Build & QA NSIS Installer
- **Requires**: Spare Windows PC/VM (clean, never had `quarry.db`)
- Build: `npm run electron:build-win` on the current machine
- Install on spare PC and run through: fresh boot, enrollment, single-instance, backup/recovery, print, graceful exit, upgrade preservation

### 5. P7.3 — Stage 3 Proof Update & Flip Private
- After P7.1 passes: remove Stage 2 legacy dual-publish section from `release.yml`
- Tag `v2.5.1` proof release → verify auto-update on spare PC
- Flip `MBM-Quarry-ERP` private
- Consider flipping `MBM-Owner-Dashboard` and `Mbm-android-app` private too

### 6. P7.4 — Palakkad Quarry PC Commissioning
- Physical access to Palakkad PC required
- Install v2.5.1, run enrollment wizard, import 99 vehicles CSV, verify sync + printing

### 7. Security Cleanup
- Rotate GitHub PAT (scope to only needed repos)
- Change `judahvijai@gmail.com` and `ajai@mbm.com` passwords if still using defaults
- Review all 3 repo visibility settings

### 8. Phase 8 — Android (DEFERRED per R5-10)

## Key Files to Read Before Resuming

1. `E:\project\MBM1\docs\handoff\AI_HANDOFF.md` — Full project state
2. `E:\project\MBM1\docs\REMEDIATION_PLAN_2026_11.md` — Complete remediation blueprint (1023 lines)
3. `E:\project\MBM1\GEMINI.md` — Non-negotiable rules (NEVER reset DBs, delete migrations, etc.)
4. `E:\project\MBM1\.env` — Supabase credentials
5. `E:\project\MBM1\package.json` lines 145-152 — electron-builder publish config
6. `E:\project\MBM1\.github\workflows\release.yml` — Dual-publish pipeline
7. `E:\project\MBM1\.github\workflows\ci.yml` — CI workflow (14 steps, all green)

## Non-Negotiable Rules (from GEMINI.md)
1. **Never reset databases or delete migrations**
2. **Never recreate schemas**
3. **Never rename Prisma models or database columns**
4. **Never modify IDs or change relations** (unless explicitly approved)
5. **Always preserve existing user data**
6. **Prefer additive migrations**

## Environment Notes
- MinGit: `$env:PATH = "$env:LOCALAPPDATA\MinGit\cmd;$env:PATH"`
- PowerShell: no `&&`, use `;` or `cmd /c`
- npm: use `cmd /c "npm ..."` (ExecutionPolicy blocks npm.ps1)
- Git push: use PAT in URL `https://<PAT>@github.com/judahwilson-v/REPO.git` (PAT is in user's chat history / GitHub Actions secrets)
- Supabase direct pooler: hostname unreachable from sandbox (use REST API or browser SQL Editor)
