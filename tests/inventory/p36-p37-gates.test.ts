import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({
  db: null as any,
  calls: [] as Array<{ op: string; table: string; id?: string }>,
  remoteSiteRow: { id: "default", quarry_site_id: "palakkad-main" } as Record<string, any> | null,
  remoteSiteError: null as { message: string } | null,
  remoteRows: {} as Record<string, any[]>,
}));

vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/client-sync", () => ({
  createSyncClient: async () => ({
    from: (table: string) => ({
      select: (columns?: string) => {
        const filters: Record<string, any> = {};
        let gtCol = "";
        let gtVal = "";
        const query: any = {
          eq: (col: string, val: any) => {
            filters[col] = val;
            return query;
          },
          gt: (col: string, val: any) => {
            gtCol = col;
            gtVal = String(val);
            return query;
          },
          maybeSingle: async () => {
            state.calls.push({ op: `select:${columns ?? "*"}`, table, id: filters.id });
            if (table === "global_settings" && filters.id === "default") {
              return { data: state.remoteSiteRow, error: state.remoteSiteError };
            }
            return { data: null, error: null };
          },
          order: async () => {
            state.calls.push({ op: "pull_select", table });
            if (table === "audit_logs") return { data: [], error: null };
            const rows = (state.remoteRows[table] ?? []).filter((r) => !gtCol || String(r[gtCol] ?? "") > gtVal);
            return { data: rows, error: null };
          },
        };
        return query;
      },
      upsert: async (row: any) => {
        state.calls.push({ op: "upsert", table, id: row?.id });
        return { error: null };
      },
      delete: () => ({
        eq: async (_col: string, id: string) => {
          state.calls.push({ op: "delete", table, id });
          return { error: null };
        },
        lt: async () => ({ error: null }),
      }),
    }),
  }),
}));

import { checkDuplicateSaleBookNumber, getLastBookPage } from "@/app/actions/sales";
import { getAllDeliveryModes, resetDeliveryModes } from "@/lib/sync/delivery-gate";
import { SYNC_MODEL_CONFIG } from "@/lib/sync/sync-config";
import { pullSync, pushSync } from "@/lib/sync/sync-service";
import { initializeDatabase } from "@/lib/bootstrap";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;

function computeNextBookPage(bookNumber: number, pageNumber: number) {
  let nextBook = bookNumber;
  let nextPage = pageNumber + 1;
  if (nextPage > 100) {
    nextBook = bookNumber + 1;
    nextPage = 1;
  }
  return { bookNumber: nextBook, pageNumber: nextPage };
}

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `p36-p37-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-p36-p37-"));
  const file = path.join(tempRoot, "test.db");
  const db = new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  state.db = db;
  await initializeDatabase(db);
  return db;
}

describe("P3.6 Book/Slip + F09 Default Posture & P3.7 Single-Quarry Sync Site Lock", () => {
  beforeEach(async () => {
    prevMbmTestRoot = process.env.MBM_TEST_ROOT;
    state.calls = [];
    state.remoteSiteRow = { id: "default", quarry_site_id: "palakkad-main" };
    state.remoteSiteError = null;
    state.remoteRows = {};
    state.db = await createIsolatedDb();
    if (!process.env.MBM_TEST_ROOT && tempRoot) {
      process.env.MBM_TEST_ROOT = tempRoot;
    }
  });

  afterEach(async () => {
    resetDeliveryModes();
    if (prevMbmTestRoot === undefined) {
      delete process.env.MBM_TEST_ROOT;
    } else {
      process.env.MBM_TEST_ROOT = prevMbmTestRoot;
    }
    if (state.db) {
      await state.db.$disconnect();
      state.db = null;
    }
    if (tempRoot) {
      try {
        rmSync(tempRoot, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows lock
      }
      tempRoot = null;
    }
  });

  it("P3.6: preserves 1..100 book/page rollover across sales & boulders, duplicate detection, and 29/29 F09 legacy default", async () => {
    const initial = await getLastBookPage();
    expect(initial).toEqual({ bookNumber: 1, pageNumber: 0 });
    expect(computeNextBookPage(initial.bookNumber, initial.pageNumber)).toEqual({
      bookNumber: 1,
      pageNumber: 1,
    });

    const mat = await state.db.material.upsert({
      where: { materialName: "20 MM" },
      update: { ratePerCft: 30 },
      create: { materialName: "20 MM", ratePerCft: 30 },
    });

    const sale1 = await state.db.outgoingSale.create({
      data: {
        saleDate: new Date("2026-11-28T09:00:00Z"),
        bookNumber: 1,
        pageNumber: 99,
        vehicleNumber: "KL-09-BK-01",
        partyName: "Slip Customer",
        materialId: mat.id,
        materialName: "20 MM",
        qty: 50,
        ratePerCft: 30,
        amount: 1500,
        finalAmount: 1500,
      },
    });
    const boulder100 = await state.db.incomingBoulder.create({
      data: {
        bookNumber: 1,
        pageNumber: 100,
        vehicleNumber: "KL-09-BK-02",
        partyName: "Slip Quarry",
        qty: 100,
        rockRate: 26,
        amount: 2600,
      },
    });

    const at100 = await getLastBookPage();
    expect(at100).toEqual({ bookNumber: 1, pageNumber: 100 });
    expect(computeNextBookPage(at100.bookNumber, at100.pageNumber)).toEqual({
      bookNumber: 2,
      pageNumber: 1,
    });

    const sale2 = await state.db.outgoingSale.create({
      data: {
        saleDate: new Date("2026-11-28T09:10:00Z"),
        bookNumber: 2,
        pageNumber: 3,
        vehicleNumber: "KL-09-BK-03",
        partyName: "Slip Customer 2",
        materialId: mat.id,
        materialName: "20 MM",
        qty: 40,
        ratePerCft: 30,
        amount: 1200,
        finalAmount: 1200,
      },
    });
    expect(await getLastBookPage()).toEqual({ bookNumber: 2, pageNumber: 3 });

    // Cross-table duplicate detection + excludeId support
    expect(await checkDuplicateSaleBookNumber(1, 100)).toBe(true);
    expect(await checkDuplicateSaleBookNumber(1, 100, boulder100.id)).toBe(false);
    expect(await checkDuplicateSaleBookNumber(1, 99)).toBe(true);
    expect(await checkDuplicateSaleBookNumber(2, 3)).toBe(true);
    expect(await checkDuplicateSaleBookNumber(2, 3, sale2.id)).toBe(false);
    expect(await checkDuplicateSaleBookNumber(2, 4)).toBe(false);
    expect(sale1.id).toBeTruthy();

    // F09 posture: all models in SYNC_MODEL_CONFIG default to "legacy"
    resetDeliveryModes();
    const modes = getAllDeliveryModes();
    const modelNames = Object.keys(SYNC_MODEL_CONFIG) as Array<keyof typeof SYNC_MODEL_CONFIG>;
    expect(modelNames).toHaveLength(29);
    for (const model of modelNames) {
      expect(modes[model]).toBe("legacy");
    }
  });

  it("P3.7 (R5-09 / T21): pushSync and pullSync fail closed on mismatched or missing quarry_site_id and allow exact match", async () => {
    const mat = await state.db.material.create({
      data: {
        id: "mat-site-test",
        materialName: "SITE LOCK TEST MAT",
        ratePerCft: 28,
        createdAt: new Date("2026-11-28T09:00:00Z"),
        updatedAt: new Date("2026-11-28T09:00:00Z"),
      },
    });
    await state.db.auditLog.create({
      data: {
        id: "audit-site-test",
        entityName: "Material",
        entityId: mat.id,
        action: "create",
        payload: JSON.stringify({ after: mat }),
        createdAt: new Date("2026-11-28T09:00:01Z"),
      },
    });

    // Local workstation claims a different quarry site
    await state.db.appMeta.upsert({
      where: { key: "quarry_site_id" },
      update: { value: "other-quarry" },
      create: { key: "quarry_site_id", value: "other-quarry" },
    });
    await state.db.globalSettings.upsert({
      where: { id: "default" },
      update: { quarrySiteId: "palakkad-main" },
      create: { id: "default", quarrySiteId: "palakkad-main" },
    });

    const pushMismatch = await pushSync();
    expect(pushMismatch.status).toBe("ERROR");
    expect(pushMismatch.pushed).toBe(0);
    expect(pushMismatch.errors[0]?.error).toContain("Site mismatch: this cloud project is locked to palakkad-main");
    expect(state.calls.some((c) => c.op === "upsert" || c.op === "delete")).toBe(false);

    const pullMismatch = await pullSync();
    expect(pullMismatch.status).toBe("ERROR");
    expect(pullMismatch.pulled).toBe(0);
    expect(pullMismatch.errors[0]?.error).toContain("Site mismatch: this cloud project is locked to palakkad-main");
    expect(state.calls.some((c) => c.op === "pull_select")).toBe(false);

    // Fix local site ID, then test missing / null remote quarry_site_id fails closed
    await state.db.appMeta.update({
      where: { key: "quarry_site_id" },
      data: { value: "palakkad-main" },
    });
    state.calls = [];
    state.remoteSiteRow = null;
    expect((await pushSync()).status).toBe("ERROR");
    expect((await pullSync()).status).toBe("ERROR");
    expect(state.calls.some((c) => c.op === "upsert" || c.op === "pull_select")).toBe(false);

    state.remoteSiteRow = { id: "default", quarry_site_id: null };
    expect((await pushSync()).status).toBe("ERROR");
    expect((await pullSync()).status).toBe("ERROR");

    // Matching palakkad-main succeeds cleanly
    state.calls = [];
    state.remoteSiteRow = { id: "default", quarry_site_id: "palakkad-main" };
    const pushOk = await pushSync();
    expect(pushOk.status).toBe("IDLE");
    expect(pushOk.pushed).toBeGreaterThanOrEqual(1);
    expect(state.calls).toContainEqual({ op: "upsert", table: "materials", id: "mat-site-test" });

    const pullOk = await pullSync();
    expect(pullOk.status).toBe("IDLE");
    expect(state.calls.some((c) => c.op === "pull_select" && c.table === "materials")).toBe(true);
  });
});
