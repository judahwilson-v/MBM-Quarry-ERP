"use server";

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/prisma";
import { writeAuditEvent } from "@/lib/domain";
import { requireActor } from "@/app/actions/auth";
import { sanitizeError } from "@/lib/utils/sanitize-error";
import { businessTimestampForWrite } from "@/lib/domain/daybook/business-date";

// ---------------------------------------------------------------------------
// Fleet overview
// ---------------------------------------------------------------------------

export async function getFleetOverview() {
  try {
    const db = await getDb();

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

    const overview = vehicles.map((v) => ({
      id: v.id,
      vehicleNumber: v.vehicleNumber,
      vehicleType: v.vehicleType,
      engineHours: v.vehicleStats?.engineHours ?? 0,
      tripCount: v.tripCount,
      lastServiceDate: v.maintenanceRecords[0]?.date ?? null,
      lastServiceType: v.maintenanceRecords[0]?.serviceType ?? null,
      nextScheduleDue: v.maintenanceSchedules[0]?.nextDueDate ?? null,
      nextScheduleType: v.maintenanceSchedules[0]?.serviceType ?? null,
      totalMaintenanceCost: 0, // computed below
    }));

    // Compute total maintenance cost per vehicle
    if (overview.length > 0) {
      const costs: any[] = await db.$queryRaw`
        SELECT vehicle_id, SUM(cost) as total_cost
        FROM maintenance_records
        GROUP BY vehicle_id
      `;
      const costMap = new Map(costs.map((c) => [c.vehicle_id, Number(c.total_cost ?? 0)]));
      for (const v of overview) {
        v.totalMaintenanceCost = costMap.get(v.id) ?? 0;
      }
    }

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
    if (input.engineHours < 0) throw new Error("Engine hours cannot be negative.");
    if (input.cost != null && input.cost < 0) throw new Error("Cost cannot be negative.");

    const db = await getDb();
    const recordDate = input.date ? businessTimestampForWrite(input.date) : new Date();

    const result = await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const record = await tx.maintenanceRecord.create({
        data: {
          vehicleId: input.vehicleId,
          date: recordDate,
          engineHours: input.engineHours,
          serviceType: input.serviceType.trim(),
          description: input.description?.trim() || null,
          cost: input.cost ?? 0,
        },
      });

      // Update VehicleStats engine hours atomically
      await tx.vehicleStats.upsert({
        where: { vehicleId: input.vehicleId },
        create: {
          vehicleId: input.vehicleId,
          engineHours: input.engineHours,
        },
        update: {
          engineHours: input.engineHours,
        },
      });

      // Advance matching maintenance schedule's nextDue if applicable
      const schedules = await tx.maintenanceSchedule.findMany({
        where: { vehicleId: input.vehicleId, serviceType: input.serviceType.trim() },
      });
      for (const sched of schedules) {
        const updateData: any = {};
        if (sched.intervalHours != null && sched.nextDueHours != null) {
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
        after: { vehicleId: record.vehicleId, serviceType: record.serviceType, cost: record.cost, engineHours: record.engineHours },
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
    const schedules = await db.maintenanceSchedule.findMany({
      where,
      orderBy: { nextDueDate: "asc" },
      include: { vehicle: { select: { vehicleNumber: true } } },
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
      if (input.id) {
        schedule = await tx.maintenanceSchedule.update({ where: { id: input.id }, data });
      } else {
        schedule = await tx.maintenanceSchedule.create({ data });
      }

      await writeAuditEvent(tx, {
        entityName: "MaintenanceSchedule",
        entityId: schedule.id,
        action: input.id ? "update" : "create",
        role: actorName,
        after: { vehicleId: schedule.vehicleId, serviceType: schedule.serviceType },
      });

      return schedule;
    });

    return { success: true as const, schedule: result };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}

export async function deleteMaintenanceRecord(id: string, sessionToken?: string | null) {
  try {
    // Deleting maintenance records is a sensitive operation per R5-07
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";

    const db = await getDb();
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const record = await tx.maintenanceRecord.findUnique({ where: { id } });
      if (!record) throw new Error("Maintenance record not found.");
      await tx.maintenanceRecord.delete({ where: { id } });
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
