---
schema_version: 2
project: "MBM Quarry ERP"
project_version: "2.4.8"
stack: "Next.js 14 + Prisma/SQLite + Electron + Supabase"
last_updated: "2026-11-26"
total_docs: 35
---

# AI_INDEX.md — Project Memory Entry Point

> [!IMPORTANT]
> **START HERE.** Read this file first. Then read ONLY the files relevant to your task.
> Do NOT crawl the repository. Do NOT read all docs. Follow the links below.

## Quick Context

**MBM Quarry ERP** is an offline-first desktop ERP for quarry management (`MBM Quarry V2`), paired with Supabase (`MBM1`), a separate Vercel Owner Dashboard (`MBM-Owner-Dashboard`), and a deferred Android client (`Mbm-android-app`).
- **Stack**: Next.js 14 (App Router) + Prisma/SQLite + Electron + Supabase (cloud sync & Q2 approval bridge)
- **Published Release**: `v2.4.8` (`72dbe5c` on public `main`); local uncommitted `v2.4.9` (failing `tests/sync-completeness.test.ts:30`); GitHub review branch `repair/review-mbm-2026-11-10` @ `c881066` (last code commit `61ad321`); unpublished Nov 13 ZIP & Nov 16 11-file candidate
- **State**: **PAUSED / REMEDIATION_REQUIRED** (Supabase `503 PGRST002`, Windows packaging break on `c881066`, `MBM-Owner-Dashboard` `7038ab0` undeployed, Drive `BusinessPrivate` public inheritance, 14 tracked blockers). See [AI_HANDOFF.md](handoff/AI_HANDOFF.md) and [REMEDIATION_PLAN_2026_11.md](REMEDIATION_PLAN_2026_11.md).
- **Database**: `prisma/schema.prisma` + `src/lib/migrations/` (`001`–`008`+) & `src/lib/bootstrap.ts` + `supabase/migrations/` (subject to `GEMINI.md` additive-only rules).

---

## 🔀 Workflows — What Are You Doing?

Pick the workflow that matches your current task. Each guide tells you exactly which docs to read and in what order.

| SET | Workflow | When to Use | Guide |
|:----|:---------|:------------|:------|
| 1 | **Debug** | Bug found, error, something broke | [WORKFLOW_DEBUG.md](workflows/WORKFLOW_DEBUG.md) |
| 2 | **Feature** | Adding new functionality | [WORKFLOW_FEATURE.md](workflows/WORKFLOW_FEATURE.md) |
| 3 | **Release** | Shipping an app update | [WORKFLOW_RELEASE.md](workflows/WORKFLOW_RELEASE.md) |
| 4 | **Organize** | Full cleanup / audit / reorganization | [WORKFLOW_ORGANIZE.md](workflows/WORKFLOW_ORGANIZE.md) |

---

## 📋 File Registry

Every active core documentation file in the project, its purpose, and when to read it.

### Layer 0 — Always Read
| File | Purpose |
|:-----|:--------|
| `AGENT_DIRECTIVE.md` | Core operating principles, invariants, pre-modification protocol & completion gates |
| `AI_INDEX.md` (this file) | Entry point, navigation, file registry |
| `AI_POLICY.md` | Rules for AI behavior, doc updates, temp files |

### Layer 1 — Read Based on Task
| File | Purpose | Read When |
|:-----|:--------|:----------|
| [AI_HANDOFF.md](handoff/AI_HANDOFF.md) | Current project version, snapshot divergence, 14 active blockers | Starting any task |
| [REMEDIATION_PLAN_2026_11.md](REMEDIATION_PLAN_2026_11.md) | Order-wise November 2026 remediation blueprint (`R4`/`R5`/`P0`–`P8`) | Executing or planning any remediation |
| [SYSTEM_BLUEPRINT.md](architecture/SYSTEM_BLUEPRINT.md) | Architecture, ecosystem topology, folder structure, runtime stack | Touching architecture |
| [MODULE_INDEX.md](reference/MODULE_INDEX.md) | Which module owns which files | Finding code locations |
| [VARIABLE_MAP.md](reference/VARIABLE_MAP.md) | Canonical field names (camelCase ↔ snake_case) | Creating/renaming fields |
| [KNOWN_BUGS.md](reference/KNOWN_BUGS.md) | Active bugs (`ISS-01`–`12`, `F03`–`F14`, `T21`, `WS-01`–`04`, `ANDROID-ANON`) & postmortems | Debugging |
| [glossary.md](domain/glossary.md) | Authoritative domain terminology & invariants | Understanding business terms |
| [TASK_CONTRACT_TEMPLATE.md](workflows/TASK_CONTRACT_TEMPLATE.md) | Standardized task prompt template | Starting any implementation task |

### Layer 2 — Read When Specifically Needed
| File | Purpose | Read When |
|:-----|:--------|:----------|
| [DATABASE_MAP.md](database/DATABASE_MAP.md) | Full SQLite + Supabase schema, `001`–`008`+ migrations, `9gz`–`9hr` state | Any database change |
| [FINANCIAL_EVENT_ARCHITECTURE.md](architecture/FINANCIAL_EVENT_ARCHITECTURE.md) | Event sourcing, immutable facts, projections | Touching financial logic |
| [BUSINESS_RULES.md](reference/BUSINESS_RULES.md) | Quarry domain rules (CFT/TONS, GST, credit, approvals, open R5 gates) | Business logic changes |
| [ENGINEERING_RULES.md](reference/ENGINEERING_RULES.md) | Code standards, test/CI entrypoints, `GEMINI.md` rules, conventions | Writing new code |
| [DECISION_LOG.md](decisions/DECISION_LOG.md) | Quick-reference index of all decisions (`D-001`–`D-025`) | Questioning "why was it done this way?" |
| [ADR-001 to ADR-005](decisions/) | Core modular architecture decision records | Deep-diving a specific decision |
| [ADR-006-identity-approval-bridge-and-repo-split.md](decisions/ADR-006-identity-approval-bridge-and-repo-split.md) | Scrypt worker/owner identity, Q2 approval bridge, DPAPI & 4-stage repo split | Security, auth, approvals, or release split |
| [CHANGELOG.md](CHANGELOG.md) | Version history, what changed when | Updating release notes |
| [MAINTAINERS.md](reference/MAINTAINERS.md) | Who owns what, contact info | Coordination |
| [IDEAS.md](reference/IDEAS.md) | Unconfirmed feature ideas | Feature planning |
| [DEPLOYMENT.md](reference/DEPLOYMENT.md) | Packaging, Windows setup, Supabase migrations & `9gz`–`9hr` | Shipping a release |
| [AUTO_UPDATE.md](reference/AUTO_UPDATE.md) | Electron auto-updater setup & `MBM-Quarry-ERP-updates` split | Auto-update changes |
| [RELEASE.md](reference/RELEASE.md) | Release process checklist | Shipping a release |
| [RELEASE_NOTES.md](reference/RELEASE_NOTES.md) | User-facing release notes | Shipping a release |
| [OWNER_DASHBOARD_PRD.md](reference/OWNER_DASHBOARD_PRD.md) | Owner dashboard product requirements (`cee3e40` vs `7038ab0`) | Dashboard work |
| [QUARRY_FIELD_NOTES.md](reference/QUARRY_FIELD_NOTES.md) | Real-world quarry observations | Understanding domain |
| [AI_PROGRESS_TEMPLATE.md](handoff/AI_PROGRESS_TEMPLATE.md) | Template for long-running task checkpoints | Multi-session tasks |
| [AI_SKILLS.md](reference/AI_SKILLS.md) | Active Antigravity AI tools and plugins | Tool configuration / tool errors |

### Workflows
| File | Purpose | Read When |
|:-----|:--------|:----------|
| [WORKFLOW_DEBUG.md](workflows/WORKFLOW_DEBUG.md) | Debug & root cause analysis | Fixing bugs |
| [WORKFLOW_FEATURE.md](workflows/WORKFLOW_FEATURE.md) | Feature addition workflow | Adding features |
| [WORKFLOW_RELEASE.md](workflows/WORKFLOW_RELEASE.md) | Release & deploy workflow | Shipping a release |
| [WORKFLOW_ORGANIZE.md](workflows/WORKFLOW_ORGANIZE.md) | Full cleanup, audit, refactoring | Reorganization |
| [WORKFLOW_REVIEW.md](workflows/WORKFLOW_REVIEW.md) | Independent two-stage code review | Reviewing agent work |

### Audit
| File | Purpose |
|:-----|:--------|
| [MASTER_CODEBASE_AUDIT_REPORT.md](audit/current/MASTER_CODEBASE_AUDIT_REPORT.md) | Historical comprehensive codebase audit (`2026-08-05`) |

---

## 📐 Rules (Quick Reference)

### Search Priority
1. This file (`AI_INDEX.md`)
2. Relevant linked docs from the registry above
3. Repository search (for specific implementation details only)
4. Full repository crawl (ONLY if explicitly requested by user)

### Three-Layer Loading
- **Lower-capability models**: Read ONLY Layer 0 + Layer 1 files relevant to your task
- **Higher-capability models**: May additionally read Layer 2 files as needed
- **Never read all docs**. Budget: max 3-4 files per task.

### Temp Files
- All temp files go in `docs/_temp/`
- **NEVER** put temp files in the project root
- Every temp file MUST have YAML frontmatter with `created:` and `expires:` timestamps
- Delete expired temp files on sight

### Doc Updates
- Only update docs when architecture, business logic, database, API, or workflow actually changes
- Do NOT update docs for: formatting, comments, refactoring, CSS, typo fixes
- See `AI_POLICY.md` for full rules

### Database Changes — MANDATORY PROTOCOL (`GEMINI.md` Compliant)
Every additive DB change MUST preserve existing models/columns/data (`GEMINI.md`) and update ALL of:
1. `prisma/schema.prisma` (additive only)
2. `src/lib/migrations/` (`ALL_MIGRATIONS` additive SQLite migration + `src/lib/bootstrap.ts` DDL check)
3. `supabase/migrations/` (PostgreSQL parity migration honoring `9gz`–`9hr` RLS)
4. `supabase/release-manifest.json` (`npm run prebuild && npm run phase2:manifest`)
5. Sync engine (`src/lib/sync/`) if table is synced
