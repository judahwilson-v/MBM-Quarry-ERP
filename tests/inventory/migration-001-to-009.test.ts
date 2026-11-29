import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { ALL_MIGRATIONS, runMigrations } from "@/lib/migrations";
import { verifySchemaSync } from "@/lib/bootstrap";
import { hashPin, CONTROL_PRINCIPAL_KEY, ENROLLMENT_KEY } from "@/lib/identity/service";
import { login } from "@/app/actions/auth";
import { savePartyCollection } from "@/app/actions/credits";
import { getPartySummary } from "@/lib/domain/ledger/party-summary";
import { getReportData } from "@/lib/domain/reports/service";
import {
  createWeighbridgeTicket,
  completeWeighbridgeTicket,
  voidWeighbridgeTicket,
} from "@/app/actions/weighbridge";
import { decideChangeRequest, requestSaleRemarksEdit } from "@/app/actions/change-requests";

let tempRoot: string | null = null;
let prevDbUrl: string | undefined;

describe("P4.2 End-to-End Real Migration Upgrade (001 -> ... -> 009)", () => {
  beforeEach(async () => {
    prevDbUrl = process.env.DATABASE_URL;
    tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-mig-009-"));
    const dbFile = path.join(tempRoot, "migrated.db");
    const dbUrl = `file:${dbFile.replace(/\\/g, "/")}`;
    process.env.DATABASE_URL = dbUrl;
    state.db = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  });

  afterEach(async () => {
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (state.db) {
      await state.db.$disconnect();
      state.db = null;
    }
    if (tempRoot) {
      try {
        rmSync(tempRoot, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows file lock
      }
      tempRoot = null;
    }
  });

  it("upgrades populated pre-v9 (001..008) SQLite DB through 009 without data loss and runs party-summary, reports, weighbridge, and request-approval cleanly", async () => {
    const db: PrismaClient = state.db;

    // 1. Apply migrations 001..008 only (pre-v9 production DB state)
    const preUpgrade = await runMigrations(db, ALL_MIGRATIONS.slice(0, 8));
    expect(preUpgrade.errors).toEqual([]);
    expect(preUpgrade.applied).toBe(8);

    const v9ColCheck = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `PRAGMA table_info("outgoing_sales")`
    );
    expect(v9ColCheck.some((c) => c.name === "voided_at")).toBe(false);

    // 2. Populate realistic pre-v9 rows using v8 schema columns only (Prisma stores DateTime as Unix ms)
    const nowMs = Date.now();
    const todayDate = new Date(nowMs).toISOString().slice(0, 10);
    const ownerHash = hashPin("9595");
    const workerHash = hashPin("1515");
    await db.$executeRawUnsafe(
      `INSERT INTO "app_users" ("id","name","pin_hash","pin_salt","role","active","created_at","updated_at")
       VALUES ('u-owner','JUDAH',?,'${ownerHash.salt}','owner',1,${nowMs},${nowMs}),
              ('u-worker','EMP1',?,'${workerHash.salt}','worker',1,${nowMs},${nowMs})`,
      ownerHash.hash,
      workerHash.hash
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "app_meta" ("key","value") VALUES
       ('${ENROLLMENT_KEY}','true'),
       ('${CONTROL_PRINCIPAL_KEY}','u-owner'),
       ('quarry_site_id','palakkad-main')`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "global_settings" ("id","quarry_name","admin_pin","delete_pin","updated_at")
       VALUES ('default','Palakkad Legacy Quarry','991122','883344',${nowMs})`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "materials" ("id","material_name","rate_per_cft","created_at","updated_at")
       VALUES ('mat-20','20 MM',40,${nowMs},${nowMs})`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "parties" ("id","party_name","created_at","updated_at")
       VALUES ('p-leg','Legacy Quarry Buyer',${nowMs},${nowMs})`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "vehicles" ("id","vehicle_number","trip_count","created_at","updated_at")
       VALUES ('v-leg','KL-09-MIG-01',1,${nowMs},${nowMs})`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "inventory_stock" ("id","material_name","unit","quantity","last_updated")
       VALUES ('inv-20','20 MM','CFT',100,${nowMs})`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "outgoing_sales" (
        "id","sale_date","book_number","page_number","vehicle_id","party_id","material_id",
        "vehicle_number","party_name","material_name","rate_per_cft","qty","amount","final_amount",
        "cash_paid","bank_paid","gpay_paid","paid_total","remaining_credit","created_at","updated_at"
      ) VALUES (
        'sale-leg-1',${nowMs},1,1,'v-leg','p-leg','mat-20',
        'KL-09-MIG-01','Legacy Quarry Buyer','20 MM',40,125,5000,5000,
        2000,0,0,2000,3000,${nowMs},${nowMs}
      )`
    );
    await db.$executeRawUnsafe(
      `INSERT INTO "financial_events" (
        "id","event_id","correlation_id","event_type","entity_type","entity_id","schema_version","payload","created_at"
      ) VALUES (
        'fe-leg-1','fe-ev-leg-1','sale-leg-1','SALE_CREATED','Sale','sale-leg-1',1,?,${nowMs}
      )`,
      JSON.stringify({
        saleId: "sale-leg-1",
        bookNumber: 1,
        pageNumber: 1,
        saleDate: new Date(nowMs).toISOString(),
        vehicleId: "v-leg",
        partyId: "p-leg",
        materialId: "mat-20",
        vehicleNumber: "KL-09-MIG-01",
        partyName: "Legacy Quarry Buyer",
        materialName: "20 MM",
        qty: 125,
        originalQty: 125,
        ratePerCft: 40,
        amount: 5000,
        discountType: "fixed",
        discountValue: 0,
        finalAmount: 5000,
        cashPaid: 2000,
        bankPaid: 0,
        gPayPaid: 0,
        paidTotal: 2000,
        remainingCredit: 3000,
        tripDelta: 1,
        remarks: null,
      })
    );

    // 3. Upgrade pre-v9 DB to v9 via real migration pipeline + verifySchemaSync
    const upgrade = await runMigrations(db, ALL_MIGRATIONS);
    expect(upgrade.errors).toEqual([]);
    expect(upgrade.applied).toBe(1);
    const idempotent = await runMigrations(db, ALL_MIGRATIONS);
    expect(idempotent.errors).toEqual([]);
    expect(idempotent.applied).toBe(0);
    await expect(verifySchemaSync(db)).resolves.not.toThrow();

    // Verify existing data survived intact & additive defaults populated
    const migratedSettings = await db.globalSettings.findUniqueOrThrow({ where: { id: "default" } });
    expect(migratedSettings.quarryName).toBe("Palakkad Legacy Quarry");
    expect(migratedSettings.adminPin).toBe("991122");
    expect(migratedSettings.quarrySiteId).toBe("palakkad-main");

    // 4. party-summary + R5-02 customerAdvance on migrated DB
    const beforePay = await getPartySummary(db);
    expect(beforePay).toContainEqual(
      expect.objectContaining({
        partyName: "Legacy Quarry Buyer",
        totalCredit: 3000,
        collected: 0,
        outstanding: 3000,
        customerAdvance: 0,
      })
    );

    const ownerLogin = await login("JUDAH", "9595");
    const workerLogin = await login("EMP1", "1515");
    expect(ownerLogin.success).toBe(true);
    expect(workerLogin.success).toBe(true);
    const ownerToken = ownerLogin.token!;
    const workerToken = workerLogin.token!;

    const colRes = await savePartyCollection(
      {
        date: todayDate,
        partyName: "Legacy Quarry Buyer",
        cashPaid: 3500,
        bankPaid: 0,
        gPayPaid: 0,
        remarks: "Post-upgrade payment with advance",
      },
      workerToken
    );
    expect((colRes as any).error).toBeUndefined();
    expect(colRes).toHaveProperty("id");

    const afterPay = await getPartySummary(db);
    expect(afterPay).toContainEqual(
      expect.objectContaining({
        partyName: "Legacy Quarry Buyer",
        totalCredit: 3000,
        collected: 3500,
        outstanding: 0,
        customerAdvance: 500,
      })
    );

    // 5. reports/service on migrated DB
    const report = await getReportData();
    const dailyTotal = report.daily.salesSummary.reduce((sum, s) => sum + s.finalAmount, 0);
    expect(dailyTotal).toBe(5000);
    expect(report.monthly.partyOutstanding).toContainEqual(
      expect.objectContaining({
        partyName: "Legacy Quarry Buyer",
        outstanding: 0,
        customerAdvance: 500,
      })
    );
    expect(report.print.partyStatements).toContainEqual(
      expect.objectContaining({
        partyName: "Legacy Quarry Buyer",
        outstanding: 0,
        customerAdvance: 500,
      })
    );

    // 6. weighbridge-guards + v9 actor audit attribution on migrated DB (OUTGOING: tare first, heavier gross second)
    const wbCreate = await createWeighbridgeTicket(
      { vehicleNumber: "KL-09-MIG-01", weight: 10000, ticketType: "OUTGOING", materialId: "mat-20" },
      workerToken
    );
    expect(wbCreate.success).toBe(true);
    const wbComplete = await completeWeighbridgeTicket(wbCreate.ticket!.id, 25000, workerToken);
    expect(wbComplete.success).toBe(true);

    const wbPending = await createWeighbridgeTicket(
      { vehicleNumber: "KL-09-MIG-02", weight: 12000, ticketType: "OUTGOING", materialId: "mat-20" },
      workerToken
    );
    expect(wbPending.success).toBe(true);
    const workerVoid = await voidWeighbridgeTicket(wbPending.ticket!.id, "Forbidden worker void", workerToken);
    expect(workerVoid.success).toBe(false);
    const ownerVoid = await voidWeighbridgeTicket(wbPending.ticket!.id, "Verified owner void", ownerToken);
    expect(ownerVoid.success).toBe(true);

    const wbAudit = await db.auditLog.findFirst({
      where: { entityName: "WeighbridgeTicket", entityId: wbPending.ticket!.id, action: "update" },
      orderBy: { createdAt: "desc" },
    });
    expect(wbAudit?.actorName).toBe("JUDAH");

    // 7. request-approval on migrated OutgoingSale
    const editReq = await requestSaleRemarksEdit(
      {
        saleId: "sale-leg-1",
        proposedRemarks: "Approved post-upgrade remark",
        reason: "Migration smoke verification",
        idempotencyKey: "mig-req-1",
      },
      workerToken
    );
    expect(editReq.success).toBe(true);
    if (!editReq.success) return;

    const decide = await decideChangeRequest(editReq.request.id, { approve: true }, ownerToken);
    expect(decide).toEqual(expect.objectContaining({ success: true }));
    const updatedSale = await db.outgoingSale.findUniqueOrThrow({ where: { id: "sale-leg-1" } });
    expect(updatedSale.remarks).toBe("Approved post-upgrade remark");
  });
});
