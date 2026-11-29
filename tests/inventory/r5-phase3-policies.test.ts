import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({
  db: null as any,
  failAudit: false,
}));

vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/domain", async () => {
  const actual = await vi.importActual<typeof import("@/lib/domain")>("@/lib/domain");
  return {
    ...actual,
    writeAuditEvent: async (db: any, input: any) => {
      if (state.failAudit) {
        throw new Error("Injected audit failure");
      }
      return actual.writeAuditEvent(db, input);
    },
  };
});

import {
  saveSale,
  listSales,
  runWeeklySalesArchival,
  listArchivedSales,
  deleteEligibleArchivedSales,
} from "@/app/actions/sales";
import { saveIncomingBoulder, deleteIncomingBoulder } from "@/app/actions/purchases";
import { saveExpense, deleteExpense } from "@/app/actions/expenses";
import { saveFuelPurchase, deleteFuelPurchase } from "@/app/actions/fuel";
import { savePartyCollection, deletePartyCollection } from "@/app/actions/credits";
import { saveDayBookOpeningBalances } from "@/app/actions/daybook_offline";
import { saveEmployeeLedgerEntry } from "@/app/actions/employees";
import { login, verifyEditPassword } from "@/app/actions/auth";
import { requestSaleDelete, requestSaleFieldEdit, decideChangeRequest } from "@/app/actions/change-requests";
import { rebuildLedger } from "@/lib/domain/ledger/service";
import { fetchDayBookData } from "@/lib/daybook-actions";
import { purgeOldSupabaseData } from "@/lib/sync/sync-service";
import { purgeOldAuditLogs } from "@/lib/daybook-actions";
import { getPartySummary } from "@/lib/domain/ledger/party-summary";
import { initializeDatabase } from "@/lib/bootstrap";
import { CONTROL_PRINCIPAL_KEY, ENROLLMENT_KEY, hashPin } from "@/lib/identity/service";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;
let matId = "";

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `r5-policies-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-r5-policies-"));
  const file = path.join(tempRoot, "test.db");
  const db = new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  state.db = db;
  await initializeDatabase(db);
  return db;
}

async function seedIdentity() {
  const oHash = hashPin("9191");
  const wHash = hashPin("2121");
  const owner = await state.db.appUser.create({
    data: { name: "JUDAH", role: "owner", pinHash: oHash.hash, pinSalt: oHash.salt, active: true },
  });
  await state.db.appUser.create({
    data: { name: "EMP1", role: "worker", pinHash: wHash.hash, pinSalt: wHash.salt, active: true },
  });
  await state.db.appMeta.upsert({
    where: { key: ENROLLMENT_KEY },
    update: { value: "true" },
    create: { key: ENROLLMENT_KEY, value: "true" },
  });
  await state.db.appMeta.upsert({
    where: { key: CONTROL_PRINCIPAL_KEY },
    update: { value: owner.id },
    create: { key: CONTROL_PRINCIPAL_KEY, value: owner.id },
  });
  await state.db.globalSettings.upsert({
    where: { id: "default" },
    update: { adminPin: "313131", deletePin: "424242" },
    create: { id: "default", adminPin: "313131", deletePin: "424242" },
  });
  const ownerLogin = await login("JUDAH", "9191");
  const workerLogin = await login("EMP1", "2121");
  if (!ownerLogin.success || !workerLogin.success) throw new Error("Login failed");
  return { ownerToken: ownerLogin.token, workerToken: workerLogin.token };
}

describe("Phase 3 R5 Policies, Void, Archival, ISS-11, F-4, and Persistent Lockout", () => {
  beforeEach(async () => {
    state.failAudit = false;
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
    matId = mat.id;
  });

  afterEach(async () => {
    state.failAudit = false;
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

  it("R5-03 3c & 3b: VOID reverses stock/trips/ledger/DayBook with action='update', and rebuildLedger keeps void at 0", async () => {
    const { ownerToken, workerToken } = await seedIdentity();

    const s1 = await saveSale(
      {
        saleDate: "2026-11-20",
        vehicleNumber: "KL-09-V-101",
        partyName: "Void Test Party",
        materialId: matId,
        qty: 100,
        ratePerCft: 30,
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 1000,
        bankPaid: 500,
        gPayPaid: 0,
        bookNumber: "5",
        pageNumber: "1",
      },
      undefined,
      workerToken
    );
    expect(s1.success).toBe(true);
    const saleId = s1.data!.id;

    // File and approve DELETE -> VOID
    const delReq = await requestSaleDelete(
      { saleId, reason: "Wrong truck billed", idempotencyKey: "k-void-1" },
      workerToken
    );
    expect(delReq.success).toBe(true);
    if (!delReq.success) return;

    const voidRes = await decideChangeRequest(delReq.request.id, { approve: true }, ownerToken);
    expect(voidRes.success).toBe(true);

    // OutgoingSale preserved in DB with voidedAt
    const voided = await state.db.outgoingSale.findUnique({ where: { id: saleId } });
    expect(voided?.voidedAt).not.toBeNull();
    expect(voided?.voidReason).toBe("Wrong truck billed");

    // Inventory restored to 0 CFT, trips decremented back to 0
    const stock = await state.db.inventoryStock.findUnique({ where: { materialName: "20 MM" } });
    expect(stock?.quantity).toBe(0);
    expect(stock?.unit).toBe("CFT");
    const veh = await state.db.vehicle.findUnique({ where: { vehicleNumber: "KL-09-V-101" } });
    expect(veh?.tripCount).toBe(0);

    // DayBook and LedgerEntry both zeroed; SALE_VOIDED appended
    expect(await state.db.ledgerEntry.count({ where: { entityId: saleId } })).toBe(0);
    const dbData = await fetchDayBookData("2026-11-20");
    expect(dbData.cashSales).toBe(0);
    expect(dbData.bankSales).toBe(0);

    // rebuildLedger preserves void (never resurrects original SALE_CREATED)
    await state.db.$transaction((tx: any) => rebuildLedger(tx));
    expect(await state.db.ledgerEntry.count({ where: { entityId: saleId } })).toBe(0);

    // Sale AuditLog used action="update" (never "delete" so cloud won't hard-delete)
    const saleVoidAudit = await state.db.auditLog.findFirst({
      where: { entityName: "Sale", entityId: saleId, action: "update" },
    });
    expect(saleVoidAudit).toBeTruthy();
    expect(saleVoidAudit?.actorName).toBe("JUDAH");
  });

  it("R5-01: weekly archival hides old settled sales off main list while protecting unpaid credit and pre-3-month archive", async () => {
    const { ownerToken, workerToken } = await seedIdentity();

    const settledOld = await saveSale(
      {
        saleDate: "2026-08-01", // > 90 days before 2026-11-28
        vehicleNumber: "KL-09-AR-01",
        partyName: "Settled Customer",
        materialId: matId,
        qty: 10,
        ratePerCft: 30,
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 300,
        bankPaid: 0,
        gPayPaid: 0,
        bookNumber: "6",
        pageNumber: "1",
      },
      undefined,
      workerToken
    );
    const recentSettled = await saveSale(
      {
        saleDate: "2026-11-10", // < 90 days before 2026-11-28, > 7 days old
        vehicleNumber: "KL-09-AR-02",
        partyName: "Recent Settled",
        materialId: matId,
        qty: 10,
        ratePerCft: 30,
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 300,
        bankPaid: 0,
        gPayPaid: 0,
        bookNumber: "6",
        pageNumber: "2",
      },
      undefined,
      workerToken
    );
    const unpaidOld = await saveSale(
      {
        saleDate: "2026-08-01",
        vehicleNumber: "KL-09-AR-03",
        partyName: "Unpaid Debtor",
        materialId: matId,
        qty: 10,
        ratePerCft: 30,
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 0,
        bankPaid: 0,
        gPayPaid: 0,
        bookNumber: "6",
        pageNumber: "3",
      },
      undefined,
      workerToken
    );
    expect(settledOld.success && recentSettled.success && unpaidOld.success).toBe(true);

    const archRes = await runWeeklySalesArchival(workerToken, "2026-11-28");
    expect(archRes.success).toBe(true);
    expect(archRes.count).toBe(2); // Both settled sales archived; unpaid stays active!

    const active = await listSales();
    expect(active.map((s: any) => s.id)).toEqual([unpaidOld.data!.id]);

    const archiveList = await listArchivedSales(workerToken, "2026-11-28");
    const oldRow = archiveList.records.find((r: any) => r.id === settledOld.data!.id);
    const recentRow = archiveList.records.find((r: any) => r.id === recentSettled.data!.id);
    expect(oldRow?.eligibleForPermanentDelete).toBe(true);
    expect(recentRow?.eligibleForPermanentDelete).toBe(false);

    // Worker cannot permanently delete archived records
    const workerDel = await deleteEligibleArchivedSales([settledOld.data!.id], true, workerToken, "2026-11-28");
    expect(workerDel.success).toBe(false);

    // Owner cannot delete without explicit confirmation (returns preview)
    const previewRes = await deleteEligibleArchivedSales([settledOld.data!.id], false, ownerToken, "2026-11-28");
    expect(previewRes.success).toBe(false);
    expect((previewRes as any).confirmationRequired).toBe(true);
    expect((previewRes as any).preview).toHaveLength(1);

    // Owner cannot delete recent (< 3 months) archived record
    const recentDel = await deleteEligibleArchivedSales([recentSettled.data!.id], true, ownerToken, "2026-11-28");
    expect(recentDel.success).toBe(false);

    // Owner deletes eligible >= 3-month archived record -> Vehicle & FinancialEvent & AuditLog remain intact!
    const okDel = await deleteEligibleArchivedSales([settledOld.data!.id], true, ownerToken, "2026-11-28");
    expect(okDel.success).toBe(true);
    expect(await state.db.vehicle.findUnique({ where: { vehicleNumber: "KL-09-AR-01" } })).toBeTruthy();
    expect(await state.db.financialEvent.count({ where: { entityId: settledOld.data!.id } })).toBe(1);

    // Age-based auto-purges remain permanently paused
    expect((await purgeOldSupabaseData()).code).toBe("RETENTION_POLICY_REQUIRED");
    expect((await purgeOldAuditLogs()).code).toBe("RETENTION_POLICY_REQUIRED");
  });

  it("F10 persistent lockout survives across AppMeta state, R5-07 DayBook opening gate, and ISS-11/F-4 zero orphans & rollback", async () => {
    const { ownerToken, workerToken } = await seedIdentity();

    // 5 failed global PIN checks persist lockout in AppMeta
    for (let i = 0; i < 4; i++) {
      expect(await verifyEditPassword("0000", "edit")).toBe(false);
    }
    await expect(verifyEditPassword("0000", "edit")).rejects.toThrow(/Too many failed attempts/);
    const lockoutRow = await state.db.appMeta.findUnique({ where: { key: "lockout:global" } });
    expect(lockoutRow).toBeTruthy();
    // Even the real PIN is blocked while locked out
    await expect(verifyEditPassword("313131", "edit")).rejects.toThrow(/Too many failed attempts/);
    await state.db.appMeta.deleteMany({ where: { key: "lockout:global" } });

    // R5-07: Opening balance changes refuse worker & allow owner with AuditLog
    await expect(
      saveDayBookOpeningBalances({ businessDate: "2026-11-25", openingCashBalance: 500, openingBankBalance: 200 }, workerToken)
    ).rejects.toThrow(/Privileged controls/i);
    await saveDayBookOpeningBalances(
      { businessDate: "2026-11-25", openingCashBalance: 500, openingBankBalance: 200 },
      ownerToken
    );
    const dbAudit = await state.db.auditLog.findFirst({ where: { entityName: "DayBook" } });
    expect(dbAudit?.actorName).toBe("JUDAH");

    // Employee ledger requires enrolled actor & audits cleanly
    const emp = await state.db.employee.create({ data: { name: "Raju" } });
    await expect(
      saveEmployeeLedgerEntry({ employeeId: emp.id, date: "2026-11-25", type: "ADVANCE", amount: 500, cashPaid: 500 })
    ).rejects.toThrow(/login session/i);
    await saveEmployeeLedgerEntry(
      { employeeId: emp.id, date: "2026-11-25", type: "ADVANCE", amount: 500, cashPaid: 500 },
      workerToken
    );
    const empAudit = await state.db.auditLog.findFirst({ where: { entityName: "EmployeeLedger" } });
    expect(empAudit?.actorName).toBe("EMP1");

    // ISS-11: saveFuelPurchase -> edit -> deleteFuelPurchase leaves 0 orphan events or projections
    const fuel: any = await saveFuelPurchase(
      { date: "2026-11-25", fuelType: "DIESEL", amount: 1000, paidAmount: 1000, isCan: true },
      undefined,
      workerToken
    );
    await saveFuelPurchase(
      { id: fuel.id, date: "2026-11-25", fuelType: "DIESEL", amount: 1200, paidAmount: 1200, isCan: true },
      "313131",
      workerToken
    );
    expect(await state.db.financialEvent.count({ where: { entityType: "Expense" } })).toBe(3); // 1 emp + 2 fuel (orig + edit)

    // 9bu F-4: audit fault rolls back deleteFuelPurchase completely
    state.failAudit = true;
    const failedFuelDel = await deleteFuelPurchase(fuel.id, "424242", workerToken);
    expect((failedFuelDel as any).success).toBe(false);
    expect(await state.db.fuelPurchase.count()).toBe(1);
    state.failAudit = false;

    await deleteFuelPurchase(fuel.id, "424242", workerToken);
    expect(await state.db.fuelPurchase.count()).toBe(0);
    // Only the employee expense event & projection remain (0 fuel orphans)
    expect(await state.db.financialEvent.count({ where: { entityType: "Expense" } })).toBe(1);
    expect(await state.db.dayBookExpenseEntry.count()).toBe(1);

    // 9bu F-4: audit fault rolls back deleteExpense, deleteIncomingBoulder, deletePartyCollection
    const exp = await saveExpense({ expenseDate: "2026-11-25", expenseType: "LABOUR", amount: 250 }, undefined, workerToken);
    expect(exp.success).toBe(true);
    state.failAudit = true;
    expect((await deleteExpense(exp.data!.id, "424242", workerToken)).success).toBe(false);
    expect(await state.db.expense.count({ where: { id: exp.data!.id } })).toBe(1);
    state.failAudit = false;

    const boulder: any = await saveIncomingBoulder(
      { date: "2026-11-25", vehicleNumber: "KL-09-BL-1", partyName: "Quarry Rock", qty: 50, rockRate: 20, cashPaid: 0, bankPaid: 0, gPayPaid: 0, vehicleRent: 0, combinedPayment: false, time: "10:00", bookNumber: "9", pageNumber: "1", remarks: "Test boulder" },
      undefined,
      workerToken
    );
    expect(boulder?.error).toBeUndefined();
    expect(boulder?.id).toBeTruthy();
    state.failAudit = true;
    expect((await deleteIncomingBoulder(boulder.id, "424242", workerToken)).success).toBe(false);
    expect(await state.db.incomingBoulder.count({ where: { id: boulder.id } })).toBe(1);
    state.failAudit = false;

    // R5-03 3b: Refund vs Customer Advance tested cleanly via request-approval on paid sale
    const paidSale = await saveSale(
      {
        saleDate: "2026-11-25",
        vehicleNumber: "KL-09-RF-1",
        partyName: "Refund Mode Co",
        materialId: matId,
        qty: 10,
        ratePerCft: 30,
        discountType: "percentage",
        discountValue: 0,
        cashPaid: 300,
        bankPaid: 0,
        gPayPaid: 0,
        bookNumber: "9",
        pageNumber: "2",
      },
      undefined,
      workerToken
    );
    expect(paidSale.success).toBe(true);
    const editReq = await requestSaleFieldEdit(
      { saleId: paidSale.data!.id, changes: { qty: 6 }, reason: "Short weight", idempotencyKey: "k-adv-3b" },
      workerToken
    );
    expect(editReq.success).toBe(true);
    if (editReq.success) {
      const advRes = await decideChangeRequest(
        editReq.request.id,
        { approve: true, refundMode: "ADVANCE" },
        ownerToken
      );
      expect(advRes.success).toBe(true);
      const summaryAfter = (await getPartySummary(state.db)).find((s) => s.partyName === "Refund Mode Co");
      expect(summaryAfter).toMatchObject({ outstanding: 0, customerAdvance: 120 });
    }

    // Boulder inventory was recorded in CFT per R5-05
    const rockStock = await state.db.inventoryStock.findUnique({ where: { materialName: "ROCK" } });
    expect(rockStock?.unit).toBe("CFT");

    await state.db.party.create({ data: { partyName: "Advance Customer" } });
    await savePartyCollection(
      { partyName: "Advance Customer", collectionDate: "2026-11-25", cashPaid: 100, bankPaid: 0, gPayPaid: 0 },
      workerToken
    );
    const coll = await state.db.partyCollection.findFirst({ where: { partyName: "Advance Customer" } });
    state.failAudit = true;
    expect((await deletePartyCollection(coll!.id, "424242", workerToken)).success).toBe(false);
    expect(await state.db.partyCollection.count({ where: { id: coll!.id } })).toBe(1);
    state.failAudit = false;
    expect((await getPartySummary(state.db)).find((s) => s.partyName === "Advance Customer")?.customerAdvance).toBe(100);
  });
});
