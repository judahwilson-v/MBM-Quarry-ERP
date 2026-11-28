# AI Agent Instructions & Architecture Contract (For All AI Models: Instinct, Antigravity, Claude, ChatGPT)

Welcome, AI! This document is the primary entry point to understand and safely develop on this repository.

## 1. Documentation Hub & Master Map
All system knowledge is organized as an Obsidian-compatible knowledge graph inside `docs/`:
- **Master Map of Content (MOC / Layer 0 Entry)**: Read [`docs/HOME.md`](docs/HOME.md) and [`docs/AI_POLICY.md`](docs/AI_POLICY.md) first! `HOME.md` links every workflow and subsystem.
- **Remediation Blueprint**: Read [`docs/REMEDIATION_PLAN_2026_11.md`](docs/REMEDIATION_PLAN_2026_11.md) for phased execution and verification gates.
- **Database Architecture**: Read [`docs/database/DATABASE_MAP.md`](docs/database/DATABASE_MAP.md) for SQLite/Supabase/Prisma schemas.
- **Active State & Current Sprint**: Read [`docs/handoff/AI_HANDOFF.md`](docs/handoff/AI_HANDOFF.md).
- **Core Business Rules**: Read [`docs/reference/BUSINESS_RULES.md`](docs/reference/BUSINESS_RULES.md).
- **Engineering Safety**: Read [`docs/reference/ENGINEERING_RULES.md`](docs/reference/ENGINEERING_RULES.md).
- **Architectural Decisions**: Read [`docs/decisions/DECISION_LOG.md`](docs/decisions/DECISION_LOG.md).

## 2. Strict Rules — Never Violate
1. **Never reset the database or delete migrations.**
2. **Never drop or recreate schemas.**
3. **Never rename Prisma models or database columns.**
4. **Never modify IDs or relations without explicit user approval.**
5. **Always preserve existing user data.**
6. **Prefer additive migrations.** Backward compatibility is mandatory.
7. **Offline-First SQLite is authoritative.** Cloud Supabase is an asynchronous mirror via Transactional Outbox.

## 3. How to Update Context After Your Work
- If you make an architectural choice, log it in `docs/decisions/DECISION_LOG.md` (or add an `ADR-*.md`).
- Update the status table in `docs/handoff/AI_HANDOFF.md` before finishing your session.
- Keep markdown links in standard Obsidian format `[[Note-Name]]` so the user's Obsidian graph stays synchronized.
