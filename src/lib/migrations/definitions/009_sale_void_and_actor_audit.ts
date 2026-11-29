import type { PrismaClient } from "@prisma/client";
import type { Migration } from "../runner";

async function addMissingColumns(
  prisma: PrismaClient,
  table: string,
  specs: Array<{ name: string; definition: string }>
): Promise<string[]> {
  const existing = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    `PRAGMA table_info("${table}")`
  );
  const existingNames = new Set(existing.map((col) => col.name));
  const statements: string[] = [];
  for (const spec of specs) {
    if (!existingNames.has(spec.name)) {
      statements.push(`ALTER TABLE "${table}" ADD COLUMN "${spec.name}" ${spec.definition}`);
    }
  }
  return statements;
}

// Phase 3 additive columns for R5-01 (archival), R5-02 (customer advances),
// R5-03 3c (sale voiding without physical deletion), F05 (actor attribution),
// R5-07 (configurable high-value threshold), and R5-09 (single-quarry site lock).
const migration: Migration = {
  version: 9,
  id: "009_sale_void_and_actor_audit",
  description: "Add sale void/archive columns, advance/refund columns, actor audit attribution, and site/threshold settings",
  up: async (prisma: PrismaClient): Promise<string[]> => {
    const stmts: string[] = [];

    stmts.push(
      ...(await addMissingColumns(prisma, "outgoing_sales", [
        { name: "voided_at", definition: "DATETIME" },
        { name: "void_reason", definition: "TEXT" },
        { name: "void_change_request_id", definition: "TEXT" },
        { name: "archived_at", definition: "DATETIME" },
      ]))
    );
    stmts.push(`CREATE INDEX IF NOT EXISTS "outgoing_sales_voided_at_idx" ON "outgoing_sales"("voided_at")`);
    stmts.push(`CREATE INDEX IF NOT EXISTS "outgoing_sales_archived_at_idx" ON "outgoing_sales"("archived_at")`);

    stmts.push(
      ...(await addMissingColumns(prisma, "party_collections", [
        { name: "advance_amount", definition: "REAL NOT NULL DEFAULT 0" },
        { name: "refund_amount", definition: "REAL NOT NULL DEFAULT 0" },
      ]))
    );

    stmts.push(
      ...(await addMissingColumns(prisma, "financial_events", [
        { name: "actor_user_id", definition: "TEXT" },
        { name: "actor_name", definition: "TEXT" },
      ]))
    );

    stmts.push(
      ...(await addMissingColumns(prisma, "audit_logs", [
        { name: "actor_user_id", definition: "TEXT" },
        { name: "actor_name", definition: "TEXT" },
      ]))
    );

    stmts.push(
      ...(await addMissingColumns(prisma, "global_settings", [
        { name: "high_value_approval_threshold", definition: "REAL" },
        { name: "quarry_site_id", definition: "TEXT DEFAULT 'palakkad-main'" },
      ]))
    );

    return stmts;
  },
};

export default migration;
