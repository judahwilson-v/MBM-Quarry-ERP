# Antigravity <-> Obsidian Integration & Workspace Memory

## 1. Active Obsidian Vault & Architecture Source of Truth
- **Active Vault Path**: `E:\project` (Obsidian Vault Name: `project`)
- **Documentation Hub**: `E:\project\MBM1\docs/`
  - `database/DATABASE_MAP.md`: Core SQLite offline-first + Supabase schema and sync definitions.
  - `handoff/AI_HANDOFF.md`: Current project phase, system status, and pending tasks.
  - `decisions/DECISION_LOG.md` & `decisions/ADR-*.md`: Architectural Decision Records.
  - `reference/BUSINESS_RULES.md` & `ENGINEERING_RULES.md`: Core business & code contracts.

## 2. Non-Negotiable Core Rules ("Never Change")
1. **Never reset databases or delete migrations.**
2. **Never recreate schemas.**
3. **Never rename Prisma models or database columns.**
4. **Never modify IDs or change relations** (unless explicitly instructed and approved by user).
5. **Always preserve existing user data.**
6. **Prefer additive migrations.** Backward compatibility is mandatory.

## 3. Context Retention Protocol (Every Session)
- **Before major changes / feature work**:
  1. Inspect `MBM1/docs/handoff/AI_HANDOFF.md` for current sprint/version state.
  2. Inspect `MBM1/docs/database/DATABASE_MAP.md` and relevant ADRs in `MBM1/docs/decisions/`.
- **After completing milestones / ADRs**:
  1. Log any new architectural decision in `MBM1/docs/decisions/` or update `DECISION_LOG.md`.
  2. Keep `MBM1/docs/handoff/AI_HANDOFF.md` updated so the next agent turn or session picks up without loss of context.
  3. All changes appear live in Obsidian immediately because `E:\project` is the active vault.
