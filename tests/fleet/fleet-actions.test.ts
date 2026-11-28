import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  getFleetOverview,
  getMaintenanceHistory,
  getMaintenanceSchedules,
  saveMaintenanceRecord,
  deleteMaintenanceRecord,
  saveMaintenanceSchedule,
  deleteMaintenanceSchedule,
} from "@/app/actions/fleet";
import { login } from "@/app/actions/auth";
import { initializeDatabase } from "@/lib/bootstrap";
import {
  CONTROL_PRINCIPAL_KEY,
  ENROLLMENT_KEY,
  hashPin,
} from "@/lib/identity/service";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `fleet-actions-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-fleet-actions-"));
  const file = path.join(tempRoot, "test.db");
  const db = new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  state.db = db;
  await initializeDatabase(db);
  return db;
}

describe("P3.4 Fleet maintenance actions & KPIs", () => {
  beforeEach(async () => {
    prevMbmTestRoot = process.env.MBM_TEST_ROOT;
    state.db = await createIsolatedDb();
    if (!process.env.MBM_TEST_ROOT && tempRoot) {
      process.env.MBM_TEST_ROOT = tempRoot;
    }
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
        // Ignore transient Windows SQLite file handle delay in temp cleanup
      }
      tempRoot = null;
    }
  });

  it("updates VehicleStats engineHours atomically, advances schedules, and aggregates fuel/maint in overview", async () => {
    const vehicle = await state.db.vehicle.create({
      data: { vehicleNumber: "KL-09-FL-0001", vehicleType: "Tipper", tripCount: 12 },
    });

    await state.db.fuelPurchase.create({
      data: {
        date: new Date("2026-11-20T08:00:00.000Z"),
        fuelType: "DIESEL",
        pricePerLitre: 95,
        qtyLitre: 120,
        amount: 11400,
        paidAmount: 11400,
        creditAmount: 0,
        vehicleId: vehicle.id,
        vehicleNumber: vehicle.vehicleNumber,
        sourceEventId: "fuel-evt-1",
      },
    });

    const schedRes = await saveMaintenanceSchedule({
      vehicleId: vehicle.id,
      serviceType: "Oil Change",
      intervalHours: 500,
      intervalDays: 90,
      nextDueHours: 1000,
      nextDueDate: "2026-12-01",
    });
    expect(schedRes.success).toBe(true);

    const logRes = await saveMaintenanceRecord({
      vehicleId: vehicle.id,
      date: "2026-11-25",
      engineHours: 1050,
      serviceType: "Oil Change",
      description: "Full 1050h service",
      cost: 8500,
    });
    expect(logRes.success).toBe(true);

    const stats = await state.db.vehicleStats.findUnique({ where: { vehicleId: vehicle.id } });
    expect(stats?.engineHours).toBe(1050);

    const schedulesRes = await getMaintenanceSchedules(vehicle.id);
    expect(schedulesRes.success).toBe(true);
    expect(schedulesRes.schedules[0].nextDueHours).toBe(1550);

    const overviewRes = await getFleetOverview();
    expect(overviewRes.success).toBe(true);
    expect(overviewRes.vehicles).toHaveLength(1);
    expect(overviewRes.vehicles[0]).toMatchObject({
      vehicleNumber: "KL-09-FL-0001",
      engineHours: 1050,
      tripCount: 12,
      totalMaintenanceCost: 8500,
      totalFuelCost: 11400,
      totalFuelLitres: 120,
    });
  });

  it("rejects negative cost or engine hours without partial DB or audit writes", async () => {
    const vehicle = await state.db.vehicle.create({
      data: { vehicleNumber: "KL-09-FL-0002" },
    });

    const negHours = await saveMaintenanceRecord({
      vehicleId: vehicle.id,
      date: "2026-11-25",
      engineHours: -10,
      serviceType: "Filter",
      cost: 500,
    });
    const negCost = await saveMaintenanceRecord({
      vehicleId: vehicle.id,
      date: "2026-11-25",
      engineHours: 200,
      serviceType: "Filter",
      cost: -1,
    });
    expect(negHours.success).toBe(false);
    expect(negCost.success).toBe(false);
    expect(await state.db.maintenanceRecord.count()).toBe(0);
    expect(await state.db.auditLog.count()).toBe(0);
  });

  it("enforces requireActor on log/edit and requireControlActor on delete with full AuditLog trail", async () => {
    const vehicle = await state.db.vehicle.create({
      data: { vehicleNumber: "KL-09-FL-0003" },
    });

    const ownerHash = hashPin("8899");
    const workerHash = hashPin("1122");
    const owner = await state.db.appUser.create({
      data: { name: "JUDAH", role: "owner", pinHash: ownerHash.hash, pinSalt: ownerHash.salt, active: true },
    });
    await state.db.appUser.create({
      data: { name: "EMP1", role: "worker", pinHash: workerHash.hash, pinSalt: workerHash.salt, active: true },
    });
    await state.db.appMeta.create({ data: { key: ENROLLMENT_KEY, value: "true" } });
    await state.db.appMeta.create({ data: { key: CONTROL_PRINCIPAL_KEY, value: owner.id } });

    const ownerAuth = await login("JUDAH", "8899");
    const workerAuth = await login("EMP1", "1122");
    expect(ownerAuth.success && workerAuth.success).toBe(true);
    const ownerToken = ownerAuth.success ? ownerAuth.token : "";
    const workerToken = workerAuth.success ? workerAuth.token : "";

    const unauth = await saveMaintenanceRecord({
      vehicleId: vehicle.id,
      date: "2026-11-25",
      engineHours: 300,
      serviceType: "Greasing",
      cost: 400,
    });
    expect(unauth.success).toBe(false);

    const created = await saveMaintenanceRecord(
      {
        vehicleId: vehicle.id,
        date: "2026-11-25",
        engineHours: 300,
        serviceType: "Greasing",
        cost: 400,
      },
      workerToken
    );
    expect(created.success).toBe(true);

    const edited = await saveMaintenanceRecord(
      {
        id: created.record!.id,
        vehicleId: vehicle.id,
        date: "2026-11-25",
        engineHours: 320,
        serviceType: "Greasing + Pins",
        cost: 600,
      },
      workerToken
    );
    expect(edited.success).toBe(true);

    const workerDel = await deleteMaintenanceRecord(created.record!.id, workerToken);
    expect(workerDel.success).toBe(false);

    const ownerDel = await deleteMaintenanceRecord(created.record!.id, ownerToken);
    expect(ownerDel.success).toBe(true);

    const hist = await getMaintenanceHistory(vehicle.id);
    expect(hist.records).toHaveLength(0);

    const statsAfterDelete = await state.db.vehicleStats.findUnique({ where: { vehicleId: vehicle.id } });
    expect(statsAfterDelete?.engineHours).toBe(0);

    const audits = await state.db.auditLog.findMany({
      where: { entityName: "MaintenanceRecord", entityId: created.record!.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits.map((a: any) => a.action)).toEqual(["create", "update", "delete"]);

    // Verify schedule delete is also owner-gated
    const sched = await saveMaintenanceSchedule(
      { vehicleId: vehicle.id, serviceType: "Tyre Check", intervalDays: 30 },
      workerToken
    );
    expect(sched.success).toBe(true);
    const workerDelSched = await deleteMaintenanceSchedule(sched.schedule!.id, workerToken);
    expect(workerDelSched.success).toBe(false);
    const ownerDelSched = await deleteMaintenanceSchedule(sched.schedule!.id, ownerToken);
    expect(ownerDelSched.success).toBe(true);
  });
});
