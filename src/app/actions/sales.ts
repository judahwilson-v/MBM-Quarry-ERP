"use server";



import { Prisma } from "@prisma/client";
import { serialize } from "@/lib/utils/serialize";
import { getDb } from "@/lib/prisma";
import { triggerAutoSync } from "@/lib/sync/auto-sync";
import { deriveSalesEngine, type SalesDraft } from "@/lib/sales-engine";
import { calculateRemainingCredit, decrementVehicleTrips, incrementVehicleTrips, writeAuditEvent } from "@/lib/domain";
import { emitFinancialEvent } from "@/lib/domain/financial-events";
import { getOrCreateDayBook, recalculateDayBook } from "@/lib/domain/daybook";
import { recalculatePartyLedger } from "@/lib/domain/ledger/party-ledger-service";
import { txAdjustInventoryStock } from "@/lib/domain/inventory/service";
import { verifyEditPassword, requireActor, isEnrollmentComplete } from "@/app/actions/auth";
import { requireControlActor } from "@/lib/identity/control";
import { getPartySummary } from "@/lib/domain/ledger/party-summary";
import { validateWithSchema, SaleInputSchema, DeleteSaleSchema } from "@/lib/validators/schemas";
import { sanitizeError } from "@/lib/utils/sanitize-error";

export type SaleInput = SalesDraft & {
  id?: string;
  vehicleId?: string;
};

function normalizeVehicleNumber(value: string) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

// F08(a): master upserts run inside the caller's business transaction so a
// failed sale/purchase never leaves a committed orphan Party/Vehicle row.
async function upsertPartyByName(tx: Prisma.TransactionClient, partyName: string) {
  const name = partyName.trim();
  if (!name) return;
  const existing = await tx.party.findFirst({
    where: { partyName: { equals: name } },
    select: { id: true },
  });
  if (!existing) {
    const row = await tx.party.create({ data: { partyName: name } });
    try {
      await writeAuditEvent(tx, { entityName: "Party", entityId: row.id, action: "create", role: "system", after: row });
    } catch {
      console.warn("Failed to write audit event for party upsert");
    }
    return row;
  }
  return existing;
}

async function upsertVehicleByNumber(tx: Prisma.TransactionClient, vehicleNumber: string, partyName?: string, partyId?: string | null, qty?: number | null) {
  const normalized = normalizeVehicleNumber(vehicleNumber);
  if (!normalized) return null;

  let existing = await tx.vehicle.findUnique({
    where: { vehicleNumber: normalized },
  });

  if (!existing) {
    existing = await tx.vehicle.create({
      data: {
        vehicleNumber: normalized,
        partyName: partyName || null,
        partyId: partyId || null,
        companyBodyQty: qty || null,
      },
    });
    try {
      await writeAuditEvent(tx, { entityName: "Vehicle", entityId: existing.id, action: "create", role: "system", after: existing });
    } catch {
      console.warn("Failed to write audit event for vehicle create");
    }
  } else {
    const updateData: any = {};
    if (partyName && !existing.partyName) updateData.partyName = partyName;
    if (partyId && !existing.partyId) updateData.partyId = partyId;
    if (qty && !existing.companyBodyQty && !existing.extraBodyQty) updateData.companyBodyQty = qty;

    if (Object.keys(updateData).length > 0) {
      const before = existing;
      existing = await tx.vehicle.update({
        where: { id: existing.id },
        data: updateData,
      });
      try {
        await writeAuditEvent(tx, { entityName: "Vehicle", entityId: existing.id, action: "update", role: "system", before, after: existing });
      } catch {
        console.warn("Failed to write audit event for vehicle update");
      }
    }
  }
  return existing;
}

async function runTx<T>(txFn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const db = await getDb();
  try {
    return await db.$transaction(txFn, { maxWait: 15000, timeout: 20000 });
  } finally {
    // Fire-and-forget: don't block the server action response with sync
    setTimeout(() => triggerAutoSync().catch(console.error), 0);
  }
}


export async function listSales(options?: { includeArchived?: boolean }) {
  const db = await getDb();
  const rows = await db.outgoingSale.findMany({
    where: options?.includeArchived ? {} : { archivedAt: null },
    orderBy: [{ createdAt: "desc" }],
  });
  return serialize(rows);
}

const ARCHIVE_AFTER_DAYS = 7;
const PERMANENT_DELETE_AFTER_DAYS = 90; // 3 months max retention per R5-01

/**
 * R5-01 Weekly cleanup: archives settled ordinary sales older than 7 days
 * off the main active screen without permanently deleting any record or
 * touching unpaid credit, payments, advances, vehicles, or audit logs.
 */
export async function runWeeklySalesArchival(
  sessionToken?: string | null,
  asOfDate?: string | Date
) {
  try {
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";
    const now = asOfDate ? new Date(asOfDate) : new Date();
    const cutoff = new Date(now.getTime() - ARCHIVE_AFTER_DAYS * 86_400_000);

    const archived = await runTx(async (tx) => {
      const candidates = await tx.outgoingSale.findMany({
        where: {
          archivedAt: null,
          voidedAt: null,
          remainingCredit: { lte: 0 },
          saleDate: { lt: cutoff },
        },
        select: { id: true, partyName: true },
      });
      if (candidates.length === 0) return { count: 0, saleIds: [] as string[] };

      const summaries = await getPartySummary(tx);
      const unpaidPartyNames = new Set(
        summaries.filter((s) => s.outstanding > 0).map((s) => s.partyName)
      );
      const pendingRequests = await tx.changeRequest.findMany({
        where: { entityName: "OutgoingSale", status: "PENDING" },
        select: { entityId: true },
      });
      const pendingSaleIds = new Set(pendingRequests.map((r) => r.entityId));

      const eligibleIds = candidates
        .filter((s) => !pendingSaleIds.has(s.id) && !unpaidPartyNames.has(s.partyName))
        .map((s) => s.id);
      if (eligibleIds.length === 0) return { count: 0, saleIds: [] as string[] };

      const archivedAt = new Date();
      await tx.outgoingSale.updateMany({
        where: { id: { in: eligibleIds } },
        data: { archivedAt },
      });

      await writeAuditEvent(tx, {
        entityName: "SaleArchive",
        entityId: "weekly",
        action: "update",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        after: {
          archivedCount: eligibleIds.length,
          saleIds: eligibleIds,
          cutoffIso: cutoff.toISOString(),
        },
      });
      return { count: eligibleIds.length, saleIds: eligibleIds };
    });

    return { success: true as const, ...archived };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error), count: 0, saleIds: [] as string[] };
  }
}

/**
 * R5-01 Archive inspection: returns archived sales and indicates which are
 * eligible for owner-authorized permanent deletion (>= 3 months old, settled,
 * no unpaid customer credit or pending change request).
 */
export async function listArchivedSales(
  sessionToken?: string | null,
  asOfDate?: string | Date
) {
  try {
    await requireActor(sessionToken);
    const db = await getDb();
    const now = asOfDate ? new Date(asOfDate) : new Date();
    const deleteCutoff = new Date(now.getTime() - PERMANENT_DELETE_AFTER_DAYS * 86_400_000);

    const [archivedRows, summaries, pendingReqs] = await Promise.all([
      db.outgoingSale.findMany({
        where: { archivedAt: { not: null } },
        orderBy: [{ saleDate: "desc" }],
      }),
      getPartySummary(db as any),
      db.changeRequest.findMany({
        where: { entityName: "OutgoingSale", status: "PENDING" },
        select: { entityId: true },
      }),
    ]);

    const unpaidPartyNames = new Set(
      summaries.filter((s) => s.outstanding > 0).map((s) => s.partyName)
    );
    const pendingIds = new Set(pendingReqs.map((r) => r.entityId));

    const records = archivedRows.map((row) => {
      const reasons: string[] = [];
      if (new Date(row.saleDate) >= deleteCutoff) reasons.push("Retained inside 3-month archive window");
      if (row.remainingCredit > 0 || unpaidPartyNames.has(row.partyName)) reasons.push("Linked to unpaid customer credit");
      if (pendingIds.has(row.id)) reasons.push("Pending change request");
      if (row.voidedAt) reasons.push("Voided sale audit reference preserved");
      return {
        ...row,
        eligibleForPermanentDelete: reasons.length === 0,
        ineligibleReason: reasons.join("; ") || null,
      };
    });

    return { success: true as const, records: serialize(records) };
  } catch (error) {
    return { success: false as const, message: sanitizeError(error), records: [] };
  }
}

/**
 * R5-01 / R5-07 Owner-authorized permanent deletion of eligible >= 3-month
 * archived ordinary sales. Refuses unconfirmed calls, refuses anything under
 * 3 months or linked to unpaid credit, and preserves Vehicle, Party,
 * PartyLedger, FinancialEvent, and AuditLog records intact.
 */
export async function deleteEligibleArchivedSales(
  saleIds: string[],
  confirmed: boolean,
  sessionToken?: string | null,
  asOfDate?: string | Date
) {
  try {
    const actor = await requireControlActor(sessionToken);
    const actorName = actor?.name ?? "system";
    if (!Array.isArray(saleIds) || saleIds.length === 0) {
      throw new Error("Select at least one archived sale to inspect or delete.");
    }

    const now = asOfDate ? new Date(asOfDate) : new Date();
    const deleteCutoff = new Date(now.getTime() - PERMANENT_DELETE_AFTER_DAYS * 86_400_000);

    return await runTx(async (tx) => {
      const rows = await tx.outgoingSale.findMany({
        where: { id: { in: saleIds }, archivedAt: { not: null } },
      });
      if (rows.length === 0) {
        throw new Error("No matching archived sales found.");
      }

      const summaries = await getPartySummary(tx);
      const unpaidParties = new Set(
        summaries.filter((s) => s.outstanding > 0).map((s) => s.partyName)
      );
      const pendingReqs = await tx.changeRequest.findMany({
        where: { entityName: "OutgoingSale", status: "PENDING", entityId: { in: saleIds } },
        select: { entityId: true },
      });
      const pendingIds = new Set(pendingReqs.map((r) => r.entityId));

      for (const row of rows) {
        if (new Date(row.saleDate) >= deleteCutoff) {
          throw new Error(`Sale ${row.id} is inside the 3-month retention window and cannot be deleted.`);
        }
        if (row.remainingCredit > 0 || unpaidParties.has(row.partyName)) {
          throw new Error(`Sale ${row.id} (${row.partyName}) is linked to unpaid customer credit and must remain protected.`);
        }
        if (pendingIds.has(row.id)) {
          throw new Error(`Sale ${row.id} has a pending change request.`);
        }
        if (row.voidedAt) {
          throw new Error(`Voided sale ${row.id} must retain its transaction and audit history.`);
        }
      }

      const preview = rows.map((r) => ({
        id: r.id,
        saleDate: r.saleDate.toISOString(),
        partyName: r.partyName,
        vehicleNumber: r.vehicleNumber,
        materialName: r.materialName,
        finalAmount: r.finalAmount,
      }));

      if (!confirmed) {
        return {
          success: false as const,
          confirmationRequired: true as const,
          message: `Confirmation required: ${rows.length} archived ordinary sale(s) eligible; vehicles, credit ledgers, payments, and audit logs will be preserved.`,
          preview,
        };
      }

      await tx.outgoingSale.deleteMany({
        where: { id: { in: rows.map((r) => r.id) } },
      });

      // Audit with action="update" on SaleArchive so FinancialEvent/PartyLedger/Vehicle/AuditLog remain intact
      await writeAuditEvent(tx, {
        entityName: "SaleArchive",
        entityId: `purge-${Date.now()}`,
        action: "update",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before: { preview },
        after: { deletedArchivedSaleIds: rows.map((r) => r.id), preserved: ["Vehicle", "Party", "PartyLedger", "FinancialEvent", "AuditLog"] },
        reason: "R5-01 owner-authorized permanent deletion of >= 3-month archived settled ordinary sales.",
      });

      return {
        success: true as const,
        confirmationRequired: false as const,
        deletedCount: rows.length,
        preview,
      };
    });
  } catch (error) {
    return { success: false as const, message: sanitizeError(error) };
  }
}


export async function getLastBookPage(): Promise<{ bookNumber: number; pageNumber: number }> {
  const db = await getDb();
  
  const lastSale = await db.outgoingSale.findFirst({
    where: { bookNumber: { not: null }, pageNumber: { not: null } },
    orderBy: [{ bookNumber: "desc" }, { pageNumber: "desc" }],
    select: { bookNumber: true, pageNumber: true },
  });

  const lastBoulder = await db.incomingBoulder.findFirst({
    where: { bookNumber: { not: null }, pageNumber: { not: null } },
    orderBy: [{ bookNumber: "desc" }, { pageNumber: "desc" }],
    select: { bookNumber: true, pageNumber: true },
  });

  const compare = (a: any, b: any) => {
    if (!a) return b;
    if (!b) return a;
    if (a.bookNumber > b.bookNumber) return a;
    if (a.bookNumber < b.bookNumber) return b;
    return a.pageNumber > b.pageNumber ? a : b;
  };

  const latest = compare(lastSale, lastBoulder);

  if (!latest || latest.bookNumber === null || latest.pageNumber === null) {
    return { bookNumber: 1, pageNumber: 0 };
  }
  return { bookNumber: latest.bookNumber, pageNumber: latest.pageNumber };
}

export async function checkDuplicateSaleBookNumber(bookNo: number, pageNo: number, excludeId?: string): Promise<boolean> {
  const db = await getDb();
  const existingSale = await db.outgoingSale.findFirst({
    where: {
      bookNumber: bookNo,
      pageNumber: pageNo,
      ...(excludeId ? { id: { not: excludeId } } : {})
    },
    select: { id: true }
  });
  
  const existingBoulder = await db.incomingBoulder.findFirst({
    where: {
      bookNumber: bookNo,
      pageNumber: pageNo,
      ...(excludeId ? { id: { not: excludeId } } : {})
    },
    select: { id: true }
  });
  
  return !!existingSale || !!existingBoulder;
}



function buildSaleFinancialPayload(sale: any, extra?: Record<string, unknown>) {
  return {
    ...(extra ?? {}),
    saleId: sale.id,
    bookNumber: sale.bookNumber,
    pageNumber: sale.pageNumber,
    saleDate: sale.saleDate.toISOString(),
    vehicleId: sale.vehicleId,
    partyId: sale.partyId,
    materialId: sale.materialId,
    vehicleNumber: sale.vehicleNumber,
    partyName: sale.partyName,
    materialName: sale.materialName,
    qty: sale.qty,
    originalQty: sale.originalQty ?? sale.qty,
    quantityReason: sale.quantityReason,
    ratePerCft: sale.ratePerCft,
    amount: sale.amount,
    discountType: sale.discountType as "percentage" | "fixed",
    discountValue: sale.discountValue,
    finalAmount: sale.finalAmount,
    cashPaid: sale.cashPaid,
    bankPaid: sale.bankPaid,
    gPayPaid: sale.gPayPaid,
    paidTotal: sale.paidTotal,
    remainingCredit: calculateRemainingCredit(sale.finalAmount, sale.paidTotal),
    tripDelta: sale.tripDelta,
    remarks: sale.remarks,
  };
}

export async function saveSale(input: SaleInput, pin?: string, sessionToken?: string) {
  try {
    // Fail closed BEFORE any transactional work: once enrollment is complete a
    // valid session is mandatory, and the refusal returns as a normal failure
    // instead of an uncaught throw.
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";
    const validated = validateWithSchema(SaleInputSchema, input);
    const db = await getDb();
    const material = await db.material.findUnique({ where: { id: validated.materialId } });
    if (!material) throw new Error("Material is required.");
    // F08(a): an edit attempt is authorized BEFORE any committed master,
    // financial, or audit write (previously the PIN was checked inside the
    // transaction, after the party/vehicle upserts had already committed).
    if (validated.id) {
      if (!pin) {
        throw new Error("Admin PIN is required to edit records.");
      }
      const isAuth = await verifyEditPassword(pin);
      if (!isAuth) {
        throw new Error("Invalid Admin PIN");
      }
    }
    const normalizedVehicleNumber = normalizeVehicleNumber(validated.vehicleNumber);

    return { success: true, data: serialize(
      await runTx(async (tx) => {
        let partyId = null;
        if (validated.partyName) {
          const party = await upsertPartyByName(tx, validated.partyName);
          partyId = party?.id || null;
        }

        const parsedQty = validated.qty;
        const vehicle = await upsertVehicleByNumber(tx, normalizedVehicleNumber, validated.partyName ?? "", partyId, parsedQty);
        if (vehicle && !partyId) partyId = vehicle.partyId;

        const existing = validated.id ? await tx.outgoingSale.findUnique({ where: { id: validated.id } }) : null;
        const engine = deriveSalesEngine(
          { ...validated, partyId } as SalesDraft,
          { vehicle, material },
        );

        if (existing) {

          // FULL60: the FULL56 no-bypass rule now covers EVERY direct edit.
          // Once enrollment is complete, changing any field of an existing
          // sale requires the request-approval trail; the legacy edit action
          // and its shared PIN no longer authorize edits at all. Unenrolled
          // installs keep the previous PIN-gated behavior.
          if (await isEnrollmentComplete()) {
            throw new Error("Sale edits require an approved change request. File a request from the sales list instead.");
          }
          if (existing.vehicleId) {
            await decrementVehicleTrips(tx, existing.vehicleId, existing.tripDelta ?? 1);
          }
          const sale = await tx.outgoingSale.update({
            where: { id: existing.id },
            data: {
              saleDate: engine.saleDate,
              vehicleId: vehicle?.id ?? null,
              partyId: engine.partyId,
              vehicleNumber: engine.vehicleNumber,
              partyName: engine.partyName,
              materialId: engine.materialId,
              materialName: engine.materialName,
              ratePerCft: engine.ratePerCft,
              qty: engine.qty,
              originalQty: engine.originalQty,
              quantityReason: engine.quantityReason,
              discountType: engine.discountType,
              discountValue: engine.discountValue,
              amount: engine.amount,
              gstEnabled: engine.gstEnabled,
              gstRate: engine.gstRate,
              sgst: engine.sgst,
              cgst: engine.cgst,
              gstAmount: engine.gstAmount,
              finalAmount: engine.finalAmount,
              cashPaid: engine.cashPaid,
              bankPaid: engine.bankPaid,
              gPayPaid: engine.gPayPaid,
              paidTotal: engine.paidTotal,
              remainingCredit: calculateRemainingCredit(engine.finalAmount, engine.paidTotal),
              tripDelta: engine.tripDelta,
              remarks: engine.remarks,
            },
          });
          if (vehicle?.id) {
            await incrementVehicleTrips(tx, vehicle.id, engine.tripDelta);
          }
          const chainEvents = await tx.financialEvent.findMany({
            where: { entityType: "Sale", entityId: sale.id },
            orderBy: { createdAt: "asc" },
            select: { eventId: true, payload: true },
          });
          const supersededIds = new Set<string>(
            chainEvents
              .map((e) => (e.payload as Record<string, unknown> | null)?.supersedesEventId)
              .filter((x): x is string => typeof x === "string")
          );
          const heads = chainEvents.filter((e) => !supersededIds.has(e.eventId));
          const supersedesEventId = heads.length === 1 ? heads[0].eventId : undefined;
          await emitFinancialEvent(tx, {
            correlationId: sale.id,
            eventType: "SALE_CREATED",
            entityType: "Sale",
            entityId: sale.id,
            actorUserId: actor?.id,
            actorName,
            payload: buildSaleFinancialPayload(
              sale,
              supersedesEventId ? { supersedesEventId } : undefined
            ),
          });
          const dayBook = await getOrCreateDayBook(tx, sale.saleDate.toISOString());
          await recalculateDayBook(tx, dayBook);
          if (existing.saleDate.getTime() !== sale.saleDate.getTime()) {
            const oldBook = await getOrCreateDayBook(tx, existing.saleDate.toISOString());
            await recalculateDayBook(tx, oldBook);
          }
          if (sale.partyId) await recalculatePartyLedger(tx, sale.partyId);
          if (existing.partyId && existing.partyId !== sale.partyId) await recalculatePartyLedger(tx, existing.partyId);
          await writeAuditEvent(tx, {
            entityName: "Sale",
            entityId: sale.id,
            action: "update",
            role: actorName,
            before: existing,
            after: sale,
            reason: engine.qtyChanged ? engine.quantityReason : null,
          });

          // Sync inventory
          if (existing.materialName !== sale.materialName) {
             // Restore old material
             await txAdjustInventoryStock(tx, existing.materialName, existing.qty, 'SALE_OUT', sale.id, `Sale Updated (Material Changed): ${sale.vehicleNumber}`, "CFT");
             // Deduct new material
             await txAdjustInventoryStock(tx, sale.materialName, -sale.qty, 'SALE_OUT', sale.id, `Sale Updated (New Material): ${sale.vehicleNumber}`, "CFT");
          } else {
             const qtyDiff = existing.qty - sale.qty; // if old was 10, new is 12, diff is -2
             if (qtyDiff !== 0) {
               await txAdjustInventoryStock(tx, sale.materialName, qtyDiff, 'SALE_OUT', sale.id, `Sale Updated: ${sale.vehicleNumber}`, "CFT");
             }
          }

          return sale;
        }

        const bookNum = validated.bookNumber;
        const pageNum = validated.pageNumber;
        const sale = await tx.outgoingSale.create({
          data: {
            saleDate: engine.saleDate,
            bookNumber: bookNum ? Math.round(bookNum) : null,
            pageNumber: pageNum ? Math.round(pageNum) : null,
            vehicleId: vehicle?.id ?? null,
            partyId: engine.partyId,
            materialId: engine.materialId,
            vehicleNumber: engine.vehicleNumber,
            partyName: engine.partyName,
            materialName: engine.materialName,
            ratePerCft: engine.ratePerCft,
            qty: engine.qty,
            originalQty: engine.originalQty,
            quantityReason: engine.quantityReason,
            tripDelta: engine.tripDelta,
            discountType: engine.discountType,
            discountValue: engine.discountValue,
            amount: engine.amount,
            gstEnabled: engine.gstEnabled,
            gstRate: engine.gstRate,
            sgst: engine.sgst,
            cgst: engine.cgst,
            gstAmount: engine.gstAmount,
            finalAmount: engine.finalAmount,
            cashPaid: engine.cashPaid,
            bankPaid: engine.bankPaid,
            gPayPaid: engine.gPayPaid,
            paidTotal: engine.paidTotal,
            remainingCredit: calculateRemainingCredit(engine.finalAmount, engine.paidTotal),
            remarks: engine.remarks,
          },
        });
        await emitFinancialEvent(tx, {
          correlationId: sale.id,
          eventType: "SALE_CREATED",
          entityType: "Sale",
          entityId: sale.id,
          actorUserId: actor?.id,
          actorName,
          payload: buildSaleFinancialPayload(sale),
        });
        if (vehicle?.id) {
          await incrementVehicleTrips(tx, vehicle.id, engine.tripDelta);
        }
        if (sale.partyId) await recalculatePartyLedger(tx, sale.partyId);
        await writeAuditEvent(tx, {
          entityName: "Sale",
          entityId: sale.id,
          action: "create",
          role: actorName,
          after: sale,
          reason: engine.qtyChanged ? engine.quantityReason : null,
        });

        // Deduct inventory
        await txAdjustInventoryStock(tx, sale.materialName, -sale.qty, 'SALE_OUT', sale.id, `Sale: ${sale.vehicleNumber}`, "CFT");

        return sale;
      }),
    ) };
  } catch (error) {
    return { success: false, error: sanitizeError(error) };
  }
}


export async function deleteSale(id: string, pin?: string, sessionToken?: string) {
  try {
    // Fail closed BEFORE any transactional work: once enrollment is complete a
    // valid session is mandatory, and the refusal returns as a normal failure
    // instead of an uncaught throw.
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";
    validateWithSchema(DeleteSaleSchema, { id, pin });
    // FULL60: once enrollment is complete, deletes require the request-approval
    // trail; the shared legacy delete PIN no longer authorizes deletion.
    // Checked BEFORE the PIN so a post-enrollment refusal never reveals PIN
    // validity. Unenrolled installs keep the previous PIN-gated behavior.
    if (await isEnrollmentComplete()) {
      throw new Error("Deleting a sale requires an approved change request. File a delete request from the sales list instead.");
    }
    if (!pin || !(await verifyEditPassword(pin, "delete"))) {
      throw new Error("Invalid delete PIN");
    }
    await runTx(async (tx) => {
      const existing = await tx.outgoingSale.findUnique({ where: { id } });
      if (existing) {
        await tx.outgoingSale.delete({ where: { id } });
        
        if (existing.vehicleId) {
          const v = await tx.vehicle.findUnique({ where: { id: existing.vehicleId } });
          if (v) await decrementVehicleTrips(tx, existing.vehicleId, existing.tripDelta ?? 1);
        }
        
        // FULL60: the deletion trail is fail-closed like every other approved
        // mutation - if the audit event cannot be written the transaction
        // rolls back and nothing is deleted. A delete must never commit
        // without its trail.
        await writeAuditEvent(tx, {
          entityName: "Sale",
          entityId: id,
          action: "delete",
          role: actorName,
          before: existing,
        });

        if (existing.partyId) {
          const p = await tx.party.findUnique({ where: { id: existing.partyId } });
          if (p) await recalculatePartyLedger(tx, existing.partyId);
        }

        // Restore inventory
        const m = await tx.material.findFirst({ where: { materialName: existing.materialName } });
        if (m) {
          await txAdjustInventoryStock(tx, existing.materialName, existing.qty, 'SALE_OUT', id, `Sale Deleted: ${existing.vehicleNumber}`, "CFT");
        }
        
        // Cascade delete financial events and ledger entries
        const events = await tx.financialEvent.findMany({ where: { entityId: id } });
        const eventIds = events.map((e: any) => e.eventId);
        if (eventIds.length > 0) {
          await tx.ledgerEntry.deleteMany({ where: { financialEventId: { in: eventIds } } });
          await tx.financialEvent.deleteMany({ where: { eventId: { in: eventIds } } });
        }

        // Recalculate daybook for the sale date
        const dayBook = await getOrCreateDayBook(tx, existing.saleDate.toISOString());
        await recalculateDayBook(tx, dayBook);
      }
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: sanitizeError(error) };
  }
}


// FULL74: the bulk non-GST purge is RETIRED. Deleting many sales in one
// action destroys the record trail the owner requires (10 Nov: additions,
// edits and removals stay recorded and accountable). No PIN or session
// re-enables it. FULL75 wording honesty: corrections go one at a time
// through the request-approval trail; removing a sale record is NOT
// implemented yet, and this message must not imply it is. This function
// never deletes anything.
export async function purgeNonGstSales(_pin?: string, _sessionToken?: string) {
  return { success: false as const, error: "Bulk purge of sales has been retired. Sales are corrected one record at a time through the request-approval trail, so every change stays recorded. Removing a sale record is not supported yet, so the record stays in the books." };
}


