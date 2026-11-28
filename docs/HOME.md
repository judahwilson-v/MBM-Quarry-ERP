---
type: moc
title: MBM Quarry ERP — Documentation Home
alias: ["Home", "MOC", "Index"]
tags:
  - moc
  - home
last_updated: "2026-11-26"
---

# 🏠 MBM Quarry ERP — Documentation Home

> **Map of Content (MOC)** — The central hub linking every document in this vault.
> Open the **Graph View** (`Ctrl+G`) to see how everything connects.

---

## 🛠️ Active Remediation (November 2026)

| Document | Purpose |
|:---------|:--------|
| [[REMEDIATION_PLAN_2026_11]] | Authoritative 9-phase remediation & release-readiness blueprint (`R4` gates, `R5` policies, `G-01`–`G-12`) |
| [[AI_HANDOFF]] | Current ecosystem snapshot state (`v2.4.8` / `c881066` / `7038ab0` / `503 PGRST002`), 14 active blockers, & next steps |

---

## 🗄️ Database & Architecture

The technical foundation of the system.

| Document | Purpose |
|:---------|:--------|
| [[DATABASE_MAP]] | Core schema (38 SQLite models / 36 Supabase RLS tables), migration runner `001`–`008`+, `9gz`–`9hr` state |
| [[SYSTEM_BLUEPRINT]] | Runtime stack, ecosystem topology, `delivery-gate` (`F09`), & mandatory DB change protocol |
| [[MODULE_INDEX]] | Codebase module ownership, entry points, and file map |
| [[VARIABLE_MAP]] | Key variable names and their semantic meanings |
| [[glossary]] | Domain terminology and mathematical invariants |

---

## 📐 Architecture Decisions (ADRs)

Irreversible design choices that shape the system.

| Decision | Topic |
|:---------|:------|
| [[DECISION_LOG]] | Master index of all decisions (D-001 → D-025) |
| [[ADR-001-offline-first]] | SQLite is primary; Supabase is sync-only |
| [[ADR-002-sync-model]] | Transactional Outbox sync architecture, `F09` legacy posture, & `9gz`–`9hr` RLS |
| [[ADR-003-financial-events]] | Immutable FinancialEvent as source of truth |
| [[ADR-004-desktop-packaging]] | Electron + Next.js packaging, Owner Dashboard separation, & `MBM-Quarry-ERP-updates` split |
| [[ADR-005-domain-rules]] | Business logic layering, domain isolation, & retired `1177` / `RAID Mode` |
| [[ADR-006-identity-approval-bridge-and-repo-split]] | Scrypt `AppUser` identity, Q2 approval bridge, DPAPI sync secrets, & 4-stage repo split |

---

## 📋 Business & Domain Rules

The operational contracts that code must respect.

| Document | Purpose |
|:---------|:--------|
| [[BUSINESS_RULES]] | Authoritative quarry business logic (sales, payments, credits, approval split, open R5 gates) |
| [[ENGINEERING_RULES]] | Production safety protocol, test/verification entrypoints, `GEMINI.md` rules, regression prevention |
| [[QUARRY_FIELD_NOTES]] | Real-world observations from quarry site visits |

---

## 🔄 Handoff & Status

Session continuity for AI-assisted development.

| Document | Purpose |
|:---------|:--------|
| [[AI_HANDOFF]] | Current project state, snapshot divergence, and 14 active blockers |
| [[AI_PROGRESS_TEMPLATE]] | Template for logging AI session progress |
| [[AI_SKILLS]] | Agent capabilities and skill configurations |

---

## 🚀 Release & Deployment

| Document | Purpose |
|:---------|:--------|
| [[RELEASE_NOTES]] | Changelog and version history |
| [[RELEASE]] | Release procedures and checklist |
| [[DEPLOYMENT]] | Deployment architecture, Windows NSIS packaging, and Supabase setup |
| [[AUTO_UPDATE]] | Electron auto-updater setup & `MBM-Quarry-ERP-updates` 4-stage split |

---

## 🐛 Quality & Audit

| Document | Purpose |
|:---------|:--------|
| [[KNOWN_BUGS]] | Active bug tracker (`ISS-01`–`ISS-12`, `F03`–`F14`, `T21`, `WS-01`–`04`, `ANDROID-ANON`) & post-mortems |
| [[MASTER_CODEBASE_AUDIT_REPORT]] | Historical comprehensive codebase audit findings (`2026-08-05`) |
| [[SOURCE_OF_TRUTH_audit_2026-08-05]] | Source of truth verification audit (`2026-08-05`) |
| [[MAINTAINERS]] | Code ownership and maintenance responsibilities |

---

## 🔧 Workflows

Step-by-step procedures for common development tasks.

| Workflow | When to Use |
|:---------|:------------|
| [[WORKFLOW_FEATURE]] | Adding a new feature |
| [[WORKFLOW_DEBUG]] | Investigating and fixing bugs |
| [[WORKFLOW_RELEASE]] | Preparing and shipping a release |
| [[WORKFLOW_REVIEW]] | Reviewing code changes |
| [[WORKFLOW_ORGANIZE]] | Refactoring and cleanup |
| [[TASK_CONTRACT_TEMPLATE]] | Structuring a task assignment |

---

## 💡 Planning & Ideas

| Document | Purpose |
|:---------|:--------|
| [[IDEAS]] | Future feature ideas and speculative designs |
| [[OWNER_DASHBOARD_PRD]] | Product Requirements Document for Owner Dashboard (`cee3e40` vs `7038ab0`) |

---

## Navigation Tips

- **Graph View**: Press `Ctrl+G` to visualize all document connections
- **Backlinks**: Open the right sidebar to see what links to the current note
- **Quick Switcher**: Press `Ctrl+O` to jump to any document by name
- **Search**: Press `Ctrl+Shift+F` to search across all documents
- **Tags**: Click any `#tag` to find related documents
