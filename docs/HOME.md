---
type: moc
title: MBM Quarry ERP — Documentation Home
aliases:
  - Home
  - AI_INDEX
  - MOC
  - Index
tags:
  - moc
  - home
project: "MBM Quarry ERP"
project_version: "2.5.0-prep"
stack: "Next.js 14 + Prisma/SQLite + Electron + Supabase"
last_updated: "2026-11-28"
---

# 🏠 MBM Quarry ERP — Documentation Home

> [!IMPORTANT]
> **START HERE.** This is the single central **Map of Content (MOC)** and **AI Memory Entry Point** (replacing legacy `AI_INDEX.md`).
> Read this file first, pick the relevant workflow or subsystem note below, and open only the docs needed for your task.
> In Obsidian, press `Ctrl+G` for **Graph View** or `Ctrl+O` for **Quick Switcher**.

## Quick Ecosystem Context (As of 28 Nov 2026)

- **Scope**: Offline-first quarry desktop ERP (`MBM Quarry V2`), paired with Supabase (`MBM1` / `slgkzhchczgvfhryejqu`), a separate Vercel Owner Dashboard (`MBM-Owner-Dashboard`), and a deferred Stage 2 Android client (`Mbm-android-app`).
- **Stack**: Next.js 14 (App Router) + Prisma/SQLite + Electron + Supabase (cloud sync & Q2 approval bridge).
- **Published Release (`main`)**: `v2.4.8` (`72dbe5c` on `judahwilson-v/MBM-Quarry-ERP`).
- **Active Branch (`remediation/v2.5-release-prep`)**: `aa47b5f` — **Phases 0–4 completed and verified locally** (`tsc`, `lint`, `71` Vitest files / `434` tests, `prisma validate`, `next build`, `validate-build.js`), **blocked on owner manual actions** (`P0.1` Drive lockdown, `P0.2` GitHub PAT rotation, `P1.2`–`P1.5` Supabase Data API `503 PGRST002` & owner provisioning).
- **Database**: `prisma/schema.prisma` (`38` models) + versioned additive migrations `src/lib/migrations/` (`001`–`009`) + `src/lib/bootstrap.ts` + `supabase/migrations/` (subject to `GEMINI.md` rules).

---

## 🔀 Workflows — Start by Picking Your Task

| SET | Workflow | When to Use | Guide |
|:----|:---------|:------------|:------|
| 1 | **Debug** | Bug found, error, regression | [[WORKFLOW_DEBUG]] |
| 2 | **Feature** | Adding new functionality | [[WORKFLOW_FEATURE]] |
| 3 | **Release** | Packaging & shipping an update | [[WORKFLOW_RELEASE]] |
| 4 | **Organize** | Docs/code cleanup & audit | [[WORKFLOW_ORGANIZE]] |
| 5 | **Review** | Independent two-stage code review | [[WORKFLOW_REVIEW]] |
| — | **Task Contract** | Structuring a scoped task | [[TASK_CONTRACT_TEMPLATE]] |

---

## 📋 Active Documentation Registry

### 1. Handoff, Remediation & Policy (Layer 0–1)
| Document | Purpose |
|:---------|:--------|
| [[AI_POLICY]] | AI documentation rules, loading budget, frontmatter & hygiene standards |
| [[AI_HANDOFF]] | Live project state, Phases 2–4 verification summary, and remaining owner blockers |
| [[CHECKPOINT_2026_11_28]] | Detailed Nov 28 execution checkpoint & git recovery notes |
| [[REMEDIATION_PLAN_2026_11]] | Authoritative 9-phase remediation & release-readiness blueprint (`R4`/`R5`/`P0`–`P8`) |
| [[AI_PROGRESS_TEMPLATE]] | Checkpoint template for long multi-session tasks |

### 2. Database & Architecture (Layer 1–2)
| Document | Purpose |
|:---------|:--------|
| [[DATABASE_MAP]] | Core SQLite (`38` models) + Supabase (`36` RLS tables), migrations `001`–`009`, & cloud boundary |
| [[SYSTEM_BLUEPRINT]] | Runtime stack, ecosystem topology, `delivery-gate` (`F09`), & mandatory DB change protocol |
| [[FINANCIAL_EVENT_ARCHITECTURE]] | Event sourcing philosophy, immutable `FinancialEvent` lifecycle, & projections |
| [[MODULE_INDEX]] | Codebase module ownership, entry points, and file map |
| [[VARIABLE_MAP]] | Canonical field names (`camelCase` ↔ `snake_case`) |
| [[glossary]] | Authoritative domain terminology and accounting invariants |

### 3. Architecture Decisions (ADRs)
| Decision | Topic |
|:---------|:------|
| [[DECISION_LOG]] | Master index of all decisions (`D-001` → `D-026`) & ratified `R5` policies |
| [[ADR-001-offline-first]] | SQLite is primary; Supabase is sync-only |
| [[ADR-002-sync-model]] | Transactional Outbox sync architecture, `F09` legacy posture, & `9gz`–`9hr` RLS |
| [[ADR-003-financial-events]] | Immutable `FinancialEvent` as source of truth |
| [[ADR-004-desktop-packaging]] | Electron + Next.js packaging, Owner Dashboard separation, & updates repo split |
| [[ADR-005-domain-rules]] | Business logic layering, domain isolation, & retired `1177` / `RAID Mode` |
| [[ADR-006-identity-approval-bridge-and-repo-split]] | Scrypt `AppUser` identity, Q2 approval bridge, DPAPI sync secrets, & 4-stage repo split |

### 4. Business & Engineering Contracts
| Document | Purpose |
|:---------|:--------|
| [[BUSINESS_RULES]] | Authoritative quarry rules (sales, `CFT`/`TONS` separation, `R5-01`..`R5-09`, `R5-04` tax status) |
| [[ENGINEERING_RULES]] | Production safety protocol, build/test entrypoints, `GEMINI.md` rules |
| [[QUARRY_FIELD_NOTES]] | Real-world field observations and Palakkad quarry site notes |

### 5. Release, Deployment & History
| Document | Purpose |
|:---------|:--------|
| [[DEPLOYMENT]] | Windows NSIS packaging, DPAPI `MBM_SYNC_*` credentials, backup/restore, & Supabase prereqs |
| [[AUTO_UPDATE]] | `electron-updater` draft-first pipeline & 4-stage `MBM-Quarry-ERP-updates` repo split |
| [[CHANGELOG]] | Engineering changelog across shipped and in-development versions |
| [[RELEASE_NOTES]] | User-facing release notes history |

### 6. Quality, Planning & Agent Setup
| Document | Purpose |
|:---------|:--------|
| [[KNOWN_BUGS]] | Issue register (`ISS-01`–`12`, `F03`–`F14`, `WS-01`–`04`, `ANDROID-ANON`) & resolved post-mortems |
| [[MASTER_CODEBASE_AUDIT_REPORT]] | Historical `v1.11.5` codebase audit report (all 27 baseline defects resolved) |
| [[OWNER_DASHBOARD_PRD]] | Owner Dashboard (`MBM-Owner-Dashboard`) product requirements (`cee3e40` vs `7038ab0`) |
| [[IDEAS]] | Future feature ideas and speculative notes (unapproved) |
| [[AI_SKILLS]] | Enabled Antigravity skills and plugins |

---

## 📐 AI Navigation & Safety Rules (Quick Reference)

### Search Priority & Three-Layer Loading
1. Read `docs/HOME.md` (this file) + `[[AI_POLICY]]` (**Layer 0**).
2. Read the workflow doc + **1–2** relevant **Layer 1** context docs (`[[AI_HANDOFF]]`, `[[REMEDIATION_PLAN_2026_11]]`, `[[MODULE_INDEX]]`, `[[KNOWN_BUGS]]`).
3. Read **Layer 2** deep references (`[[DATABASE_MAP]]`, `[[BUSINESS_RULES]]`, ADRs) only when needed. Budget: max **4–5 docs** per task; never crawl the whole repo unprompted.

### File & Link Hygiene
- **Unique Filenames**: Active docs and files in `docs/archive/` MUST never share the same filename (prefix archived copies with `YYYY-MM-DD_`), preventing `[[wikilink]]` collisions and duplicate nodes in Obsidian.
- **Temp Files**: Working files belong strictly in `docs/_temp/` with YAML `created:` and `expires:` timestamps — never in project root or `docs/` root.
- **Obsidian Graph**: `.obsidian/graph.json` filters out `docs/archive/`, `docs/audit/archive/`, and `docs/_temp/` so the Graph View maps active documentation cleanly.

### Mandatory Database Change Protocol (`GEMINI.md` Compliant)
Every additive DB change MUST preserve existing models, column names, IDs, relations, and user data:
1. `prisma/schema.prisma` (additive only — never rename columns or reset DBs).
2. `src/lib/migrations/definitions/00N_*.ts` + `src/lib/migrations/index.ts` (`ALL_MIGRATIONS`).
3. `supabase/migrations/` (PostgreSQL parity honoring `9gz`–`9hr` RLS).
4. `npm run prebuild && npm run phase2:manifest` (updates `bootstrap-ddl.json`, `sync-map.json`, `schema_pg.prisma`, `release-manifest.json`).
5. `src/lib/sync/` if the table syncs.
