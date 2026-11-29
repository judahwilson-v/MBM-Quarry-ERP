"use server";

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/prisma";
import { writeAuditEvent } from "@/lib/domain";
import { requireActor } from "@/app/actions/auth";
import { requireControlActor } from "@/lib/identity/control";
import { sanitizeError } from "@/lib/utils/sanitize-error";
import { businessTimestampForWrite } from "@/lib/domain/daybook/business-date";

const DUE_SOON_DAYS = 7;
const DUE_SOON_HOURS = 25;

// ---------------------------------------------------------------------------
// Fleet overview
// ---------------------------------------------------------------------------

export async function getFleetOverview() {
  try {
    const db = await getDb();
    const now = Date.now();

    const vehicles = await db.vehicle.findMany({
      orderBy: { vehicleNumber: "asc" },
      include: {
        vehicleStats: true,
        maintenanceSchedules: {
          orderBy: { nextDueDate: "asc" },
        },
        maintenanceRecords: {
          orderBy: { date: "desc" },
          take: 1,
        },
      },
    });

    const [maintSums, fuelSums] = vehicles.length > 0
      ? await Promise.all([
          db.maintenanceRecord.groupBy({
            by: ["vehicleId"],
            _sum: { cost: true },
          }),
          db.fuelPurchase.groupBy({
            by: ["vehicleId"],
            where: { vehicleId: { not: null } },
            _sum: { amount: true, qtyLitre: true },
          }),
        ])
      : [[], []];

    const maintCostMap = new Map(
      maintSums.map((m) => [m.vehicleId, Number(m._sum.cost ?? 0)])
    );
    const fuelMap = new Map(
      fuelSums
        .filter((f): f is typeof f & { vehicleId: string } => f.vehicleId != null)
        .map((f) => [
          f.vehicleId,
          {
            cost: Number(f._sum.amount ?? 0),
            litres: Number(f._sum.qtyLitre ?? 0),
          },
        ])
    );

    const overview = vehicles.map((v) => {
      const engineHours = v.vehicleStats?.engineHours ?? 0;
      let hasOverdue = false;
      let hasDueSoon = false;

      for (const s of v.maintenanceSchedules) {
        const dateOverdue = s.nextDueDate != null && new Date(s.nextDueDate).getTime() <= now;
        const hoursOverdue = s.nextDueHours != null && engineHours >= s.nextDueHours;
        if (dateOverdue || hoursOverdue) {
          hasOverdue = true;
          break;
        }
        const dateSoon =
          s.nextDueDate != null &&
          new Date(s.nextDueDate).getTime() - now <= DUE_SOON_DAYS * 86_400_000;
        const hoursSoon =
          s.nextDueHours != null && s.nextDueHours - engineHours <= DUE_SOON_HOURS;
        if (dateSoon || hoursSoon) {
          hasDueSoon = true;
        }
      }

      const scheduleWithHours = v.maintenanceSchedules.find((s) => s.nextDueHours != null);
      const firstSchedule = v.maintenanceSchedules[0] ?? null;
      const dueStatus: "overdue" | "due_soon" | "ok" | "none" = hasOverdue
        ? "overdue"
        : hasDueSoon
          ? "due_soon"
          : v.maintenanceSchedules.length > 0
            ? "ok"
            : "none";

      const fuel = fuelMap.get(v.id);

      return {
        id: v.id,
        vehicleNumber: v.vehicleNumber,
        vehicleType: v.vehicleType,
        engineHours,
        tripCount: v.tripCount,
        lastServiceDate: v.maintenanceRecords[0]?.date ?? null,
        lastServiceType: v.maintenanceRecords[0]?.serviceType ?? null,
        nextScheduleDue: firstSchedule?.nextDueDate ?? null,
        nextScheduleDueHours: scheduleWithHours?.nextDueHours ?? null,
        nextScheduleType: firstSchedule?.serviceType ?? scheduleWithHours?.serviceType ?? null,
        dueStatus,
        totalMaintenanceCost: maintCostMap.get(v.id) ?? 0,
        totalFuelCost: fuel?.cost ?? 0,
        totalFuelLitres: fuel?.litres ?? 0,
      };
    });

    return { success: true as const, vehicles: overview };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error), vehicles: [] };
  }
}

// ---------------------------------------------------------------------------
// Maintenance records
// ---------------------------------------------------------------------------

export async function getMaintenanceHistory(vehicleId?: string) {
  try {
    const db = await getDb();
    const where = vehicleId ? { vehicleId } : {};
    const records = await db.maintenanceRecord.findMany({
      where,
      orderBy: { date: "desc" },
      include: { vehicle: { select: { vehicleNumber: true } } },
    });
    return { success: true as const, records };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error), records: [] };
  }
}

export async function saveMaintenanceRecord(
  input: {
    id?: string;
    vehicleId: string;
    date: string;
    engineHours: number;
    serviceType: string;
    description?: string;
    cost?: number;
  },
  sessionToken?: string | null
) {
  try {
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";

    if (!input.vehicleId) throw new Error("Vehicle is required.");
    if (!input.serviceType?.trim()) throw new Error("Service type is required.");
    if (!Number.isFinite(input.engineHours) || input.engineHours < 0) {
      throw new Error("Engine hours cannot be negative.");
    }
    if (input.cost != null && (!Number.isFinite(input.cost) || input.cost < 0)) {
      throw new Error("Cost cannot be negative.");
    }

    const db = await getDb();
    const recordDate = input.date ? businessTimestampForWrite(input.date) : new Date();

    const result = await db.$transaction(async (tx: Prisma.TransactionClient) => {
      let record;
      if (input.id) {
        const existing = await tx.maintenanceRecord.findUnique({ where: { id: input.id } });
        if (!existing) throw new Error("Maintenance record not found.");

        record = await tx.maintenanceRecord.update({
          where: { id: input.id },
          data: {
            vehicleId: input.vehicleId,
            date: recordDate,
            engineHours: input.engineHours,
            serviceType: input.serviceType.trim(),
            description: input.description?.trim() || null,
            cost: input.cost ?? 0,
          },
        });

        await writeAuditEvent(tx, {
          entityName: "MaintenanceRecord",
          entityId: record.id,
          action: "update",
          role: actorName,
          before: {
            vehicleId: existing.vehicleId,
            serviceType: existing.serviceType,
            cost: existing.cost,
            engineHours: existing.engineHours,
          },
          after: {
            vehicleId: record.vehicleId,
            serviceType: record.serviceType,
            cost: record.cost,
            engineHours: record.engineHours,
          },
        });
      } else {
        record = await tx.maintenanceRecord.create({
          data: {
            vehicleId: input.vehicleId,
            date: recordDate,
            engineHours: input.engineHours,
            serviceType: input.serviceType.trim(),
            description: input.description?.trim() || null,
            cost: input.cost ?? 0,
          },
        });

        // Advance matching maintenance schedule's nextDue on new service log
        const schedules = await tx.maintenanceSchedule.findMany({
          where: { vehicleId: input.vehicleId, serviceType: input.serviceType.trim() },
        });
        for (const sched of schedules) {
          const updateData: any = {};
          if (sched.intervalHours != null) {
            updateData.nextDueHours = input.engineHours + sched.intervalHours;
          }
          if (sched.intervalDays != null) {
            const next = new Date(recordDate);
            next.setDate(next.getDate() + sched.intervalDays);
            updateData.nextDueDate = next;
          }
          if (Object.keys(updateData).length > 0) {
            await tx.maintenanceSchedule.update({
              where: { id: sched.id },
              data: updateData,
            });
          }
        }

        await writeAuditEvent(tx, {
          entityName: "MaintenanceRecord",
          entityId: record.id,
          action: "create",
          role: actorName,
          after: {
            vehicleId: record.vehicleId,
            serviceType: record.serviceType,
            cost: record.cost,
            engineHours: record.engineHours,
          },
        });
      }

      // Sync VehicleStats engine hours atomically from highest recorded reading
      const maxStats = await tx.maintenanceRecord.aggregate({
        where: { vehicleId: input.vehicleId },
        _max: { engineHours: true },
      });
      const syncedHours = Math.max(input.engineHours, maxStats._max.engineHours ?? 0);
      await tx.vehicleStats.upsert({
        where: { vehicleId: input.vehicleId },
        create: {
          vehicleId: input.vehicleId,
          engineHours: syncedHours,
        },
        update: {
          engineHours: syncedHours,
        },
      });

      return record;
    });

    return { success: true as const, record: result };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}

// ---------------------------------------------------------------------------
// Maintenance schedules
// ---------------------------------------------------------------------------

export async function getMaintenanceSchedules(vehicleId?: string) {
  try {
    const db = await getDb();
    const where = vehicleId ? { vehicleId } : {};
    const now = Date.now();
    const rawSchedules = await db.maintenanceSchedule.findMany({
      where,
      orderBy: { nextDueDate: "asc" },
      include: {
        vehicle: {
          select: {
            vehicleNumber: true,
            vehicleStats: { select: { engineHours: true } },
          },
        },
      },
    });
    const schedules = rawSchedules.map((s) => {
      const currentHours = s.vehicle?.vehicleStats?.engineHours ?? 0;
      const hoursRemaining = s.nextDueHours != null ? s.nextDueHours - currentHours : null;
      const daysRemaining =
        s.nextDueDate != null
          ? Math.ceil((new Date(s.nextDueDate).getTime() - now) / 86_400_000)
          : null;
      const status: "overdue" | "due_soon" | "ok" =
        (daysRemaining != null && daysRemaining <= 0) || (hoursRemaining != null && hoursRemaining <= 0)
          ? "overdue"
          : (daysRemaining != null && daysRemaining <= DUE_SOON_DAYS) ||
              (hoursRemaining != null && hoursRemaining <= DUE_SOON_HOURS)
            ? "due_soon"
            : "ok";
      return {
        ...s,
        currentEngineHours: currentHours,
        hoursRemaining,
        daysRemaining,
        status,
      };
    });
    return { success: true as const, schedules };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error), schedules: [] };
  }
}

export async function saveMaintenanceSchedule(
  input: {
    id?: string;
    vehicleId: string;
    serviceType: string;
    intervalHours?: number;
    intervalDays?: number;
    nextDueHours?: number;
    nextDueDate?: string;
  },
  sessionToken?: string | null
) {
  try {
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";

    if (!input.vehicleId) throw new Error("Vehicle is required.");
    if (!input.serviceType?.trim()) throw new Error("Service type is required.");
    if (input.intervalHours != null && input.intervalHours < 0) {
      throw new Error("Interval hours cannot be negative.");
    }
    if (input.intervalDays != null && input.intervalDays < 0) {
      throw new Error("Interval days cannot be negative.");
    }
    if (input.nextDueHours != null && input.nextDueHours < 0) {
      throw new Error("Next due hours cannot be negative.");
    }

    const db = await getDb();
    const data = {
      vehicleId: input.vehicleId,
      serviceType: input.serviceType.trim(),
      intervalHours: input.intervalHours ?? null,
      intervalDays: input.intervalDays ?? null,
      nextDueHours: input.nextDueHours ?? null,
      nextDueDate: input.nextDueDate ? new Date(input.nextDueDate) : null,
    };

    const result = await db.$transaction(async (tx: Prisma.TransactionClient) => {
      let schedule;
      let before: any = null;
      if (input.id) {
        const existing = await tx.maintenanceSchedule.findUnique({ where: { id: input.id } });
        if (!existing) throw new Error("Maintenance schedule not found.");
        before = {
          vehicleId: existing.vehicleId,
          serviceType: existing.serviceType,
          nextDueHours: existing.nextDueHours,
          nextDueDate: existing.nextDueDate,
        };
        schedule = await tx.maintenanceSchedule.update({ where: { id: input.id }, data });
      } else {
        schedule = await tx.maintenanceSchedule.create({ data });
      }

      await writeAuditEvent(tx, {
        entityName: "MaintenanceSchedule",
        entityId: schedule.id,
        action: input.id ? "update" : "create",
        role: actorName,
        before,
        after: {
          vehicleId: schedule.vehicleId,
          serviceType: schedule.serviceType,
          nextDueHours: schedule.nextDueHours,
          nextDueDate: schedule.nextDueDate,
        },
      });

      return schedule;
    });

    return { success: true as const, schedule: result };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}

export async function deleteMaintenanceSchedule(id: string, sessionToken?: string | null) {
  try {
    const actor = await requireControlActor(sessionToken);
    const actorName = actor?.name ?? "system";

    const db = await getDb();
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const sched = await tx.maintenanceSchedule.findUnique({ where: { id } });
      if (!sched) throw new Error("Maintenance schedule not found.");
      await tx.maintenanceSchedule.delete({ where: { id } });
      await writeAuditEvent(tx, {
        entityName: "MaintenanceSchedule",
        entityId: id,
        action: "delete",
        role: actorName,
        before: { vehicleId: sched.vehicleId, serviceType: sched.serviceType },
      });
    });

    return { success: true as const };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}

export async function deleteMaintenanceRecord(id: string, sessionToken?: string | null) {
  try {
    // Deleting maintenance records is an owner-controlled operation per R5-07
    const actor = await requireControlActor(sessionToken);
    const actorName = actor?.name ?? "system";

    const db = await getDb();
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const record = await tx.maintenanceRecord.findUnique({ where: { id } });
      if (!record) throw new Error("Maintenance record not found.");
      await tx.maintenanceRecord.delete({ where: { id } });

      const remaining = await tx.maintenanceRecord.aggregate({
        where: { vehicleId: record.vehicleId },
        _max: { engineHours: true },
      });
      await tx.vehicleStats.upsert({
        where: { vehicleId: record.vehicleId },
        create: {
          vehicleId: record.vehicleId,
          engineHours: remaining._max.engineHours ?? 0,
        },
        update: {
          engineHours: remaining._max.engineHours ?? 0,
        },
      });

      await writeAuditEvent(tx, {
        entityName: "MaintenanceRecord",
        entityId: id,
        action: "delete",
        role: actorName,
        before: { vehicleId: record.vehicleId, serviceType: record.serviceType, cost: record.cost },
      });
    });

    return { success: true as const };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}
