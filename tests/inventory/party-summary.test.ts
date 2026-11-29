import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { saveSale } from "@/app/actions/sales";
import {
  listPartyCollectionSummary,
  listPartyCreditSummary,
  savePartyCollection,
  listPartyLedgerEntries,
} from "@/app/actions/credits";
import { getPartySummary } from "@/lib/domain/ledger/party-summary";
import { getReportData } from "@/lib/domain/reports/service";
import { initializeDatabase } from "@/lib/bootstrap";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;
let materialId = "";

async function configureIsolatedPragmas(db: PrismaClient): Promise<PrismaClient> {
  await db.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  await db.$executeRawUnsafe("PRAGMA synchronous = NORMAL;");
  await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
  await db.$executeRawUnsafe("PRAGMA foreign_keys = ON;");
  return db;
}

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `party-summary-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return configureIsolatedPragmas(new PrismaClient({ datasources: { db: { url: `file:${file}?connection_limit=1` } } }));
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-party-summary-"));
  const file = path.join(tempRoot, "test.db");
  const db = await configureIsolatedPragmas(new PrismaClient({ datasources: { db: { url: `file:${file}?connection_limit=1` } } }));
  state.db = db;
  await initializeDatabase(db);
  return db;
}

describe("P3.2 / P3.3 / R5-02 Party summary, report snapshot, and customer advances", () => {
  beforeEach(async () => {
    prevMbmTestRoot = process.env.MBM_TEST_ROOT;
    state.db = await createIsolatedDb();
    if (!process.env.MBM_TEST_ROOT && tempRoot) {
      process.env.MBM_TEST_ROOT = tempRoot;
    }
    const mat = await state.db.material.upsert({
      where: { materialName: "20 MM" },
      update: { ratePerCft: 30 },
      create: { materialName: "20 MM", ratePerCft: 30 },
    });
    materialId = mat.id;
  });

  afterEach(async () => {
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
        // Ignore transient Windows handle release delay
      }
      tempRoot = null;
    }
  });

  it("includes OutgoingSale remainingCredit without requiring PartyCredit rows (resolving -17.50 -> 132.50)", async () => {
    const saleRes = await saveSale({
      saleDate: "2026-11-20",
      vehicleNumber: "KL-09-PA-01",
      partyName: "Alpha Builders",
      materialId,
      qty: 5,
      ratePerCft: 30, // finalAmount = 150
      discountType: "percentage",
      discountValue: 0,
      cashPaid: 0,
      bankPaid: 0,
      gPayPaid: 0,
      bookNumber: "1",
      pageNumber: "1",
    });
    expect(saleRes.success).toBe(true);

    const collRes: any = await savePartyCollection({
      partyName: "Alpha Builders",
      collectionDate: "2026-11-21",
      cashPaid: 17.5,
      bankPaid: 0,
      gPayPaid: 0,
    });
    expect(collRes?.error).toBeUndefined();

    const summary = await listPartyCollectionSummary();
    expect(summary).toHaveLength(1);
    expect(summary[0]).toMatchObject({
      partyName: "Alpha Builders",
      totalCredit: 150,
      collected: 17.5,
      outstanding: 132.5,
      customerAdvance: 0,
      supplierPayable: 0,
    });

    const creditSummary = await listPartyCreditSummary();
    expect(creditSummary).toEqual([
      { partyName: "Alpha Builders", totalCredit: 150, truckCount: 1 },
    ]);

    const report = await getReportData();
    expect(report.monthly.partyOutstanding[0]).toMatchObject({
      partyName: "Alpha Builders",
      outstanding: 132.5,
      customerAdvance: 0,
      totalCredit: 150,
      collected: 17.5,
    });
    expect(report.print.partyStatements[0]).toMatchObject({
      partyName: "Alpha Builders",
      outstanding: 132.5,
      customerAdvance: 0,
    });
  });

  it("represents customer overpayment strictly as customerAdvance >= 0 and never negative outstanding (R5-02)", async () => {
    const saleRes = await saveSale({
      saleDate: "2026-11-20",
      vehicleNumber: "KL-09-ADV-1",
      partyName: "Metro Infra",
      materialId,
      qty: 100,
      ratePerCft: 50, // 5000 on credit
      remarks: "Agreed rate",
      discountType: "percentage",
      discountValue: 0,
      cashPaid: 0,
      bankPaid: 0,
      gPayPaid: 0,
      bookNumber: "1",
      pageNumber: "2",
    });
    expect(saleRes.success).toBe(true);

    const collRes: any = await savePartyCollection({
      partyName: "Metro Infra",
      collectionDate: "2026-11-22",
      cashPaid: 6000,
      bankPaid: 0,
      gPayPaid: 0,
      remarks: "On-account advance",
    });
    expect(collRes?.error).toBeUndefined();

    const storedColl = await state.db.partyCollection.findFirst({
      where: { partyName: "Metro Infra" },
    });
    expect(storedColl?.advanceAmount).toBe(1000);

    const summary = await getPartySummary(state.db);
    expect(summary).toHaveLength(1);
    expect(summary[0]).toEqual({
      partyName: "Metro Infra",
      totalCredit: 5000,
      collected: 6000,
      outstanding: 0,
      customerAdvance: 1000,
      supplierPayable: 0,
    });

    const party = await state.db.party.findUnique({ where: { partyName: "Metro Infra" } });
    const ledger = await listPartyLedgerEntries(party!.id);
    const types = ledger.map((r: any) => r.type);
    expect(types).toContain("PAYMENT_RECEIVED");
    expect(types).toContain("CUSTOMER_ADVANCE");
  });

  it("handles concurrent getReportData() snapshot reads alongside writes without torn totals", async () => {
    const writes = Promise.all([
      saveSale({
        saleDate: "2026-11-24",
        vehicleNumber: "KL-09-SN-01",
        partyName: "Snapshot Co",
        materialId,
        qty: 10,
        ratePerCft: 30.1,
        remarks: "Rate 30.1",
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 100.1,
        bankPaid: 50.2,
        gPayPaid: 0,
        bookNumber: "2",
        pageNumber: "1",
      }),
      saveSale({
        saleDate: "2026-11-24",
        vehicleNumber: "KL-09-SN-02",
        partyName: "Snapshot Co",
        materialId,
        qty: 5,
        ratePerCft: 30.1,
        remarks: "Rate 30.1",
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 0.2,
        bankPaid: 0,
        gPayPaid: 10.3,
        bookNumber: "2",
        pageNumber: "2",
      }),
    ]);

    const reads = Promise.all([getReportData(), getReportData(), getReportData()]);
    const writeResults = await writes;
    expect(writeResults.map((r) => r.success)).toEqual([true, true]);
    const snap = await reads;
    expect(snap).toHaveLength(3);

    const finalReport = await getReportData();
    // 301.00 + 150.50 = 451.50; cash 100.30, bank 50.20, gpay 10.30 -> remainingCredit 290.70 (exact integer paise)
    expect(finalReport.daily.cashBankGpaySummary).toEqual({
      cash: 100.3,
      bank: 50.2,
      gpay: 10.3,
    });
    expect(finalReport.monthly.partyOutstanding[0]).toMatchObject({
      partyName: "Snapshot Co",
      outstanding: 290.7,
      customerAdvance: 0,
    });
  });

  it("excludes voided sales from summary, ledger, and report totals", async () => {
    const s1 = await saveSale({
      saleDate: "2026-11-25",
      vehicleNumber: "KL-09-VD-01",
      partyName: "Voidable Co",
      materialId,
      qty: 10,
      ratePerCft: 40,
      remarks: "Void test sale",
      discountType: "percentage",
      discountValue: 0,
      cashPaid: 0,
      bankPaid: 0,
      gPayPaid: 0,
      bookNumber: "3",
      pageNumber: "1",
    });
    expect(s1.success).toBe(true);

    await state.db.outgoingSale.update({
      where: { id: s1.data!.id },
      data: { voidedAt: new Date(), voidReason: "Entered twice" },
    });

    const summary = await getPartySummary(state.db);
    expect(summary).toEqual([]);

    const report = await getReportData();
    expect(report.daily.salesSummary).toHaveLength(0);
    expect(report.monthly.partyOutstanding.find((p) => p.partyName === "Voidable Co")?.outstanding ?? 0).toBe(0);
  });
});
