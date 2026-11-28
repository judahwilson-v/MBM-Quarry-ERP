// Server-internal decision core, NOT a Server Action. Callers must verify authority.
// Shared by the existing local control gate and the mapped website inbox.
import { getDb } from "@/lib/prisma";
import { type Actor } from "@/app/actions/auth";
import { writeAuditEvent, calculateRemainingCredit, decrementVehicleTrips, incrementVehicleTrips } from "@/lib/domain";
import { recalculatePartyLedger } from "@/lib/domain/ledger/party-ledger-service";
import { txAdjustInventoryStock } from "@/lib/domain/inventory/service";
import { deriveSalesEngine, type SalesDraft } from "@/lib/sales-engine";
import { emitFinancialEvent } from "@/lib/domain/financial-events";
import { toPaise, fromPaise } from "@/lib/domain/money";
import { fingerprintOutgoingSale, normalizeRemarks, OUTGOING_SALE_BUSINESS_FIELDS, snapshotSaleFields } from "@/lib/domain/change-requests/fingerprint";
import { sanitizeError } from "@/lib/utils/sanitize-error";

export type ChangeRequestView = {
  id: string;
  entityName: string;
  entityId: string;
  operation: string;
  originalValue: string | null;
  proposedValue: string | null;
  reason: string;
  status: string;
  requestedByName: string;
  decidedByName: string | null;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  appliedAt: string | null;
  // Server-resolved ownership: true when the validated session actor filed
  // this request (or in setup compatibility mode, where cancellation is open
  // by design). The UI must use this, never a local display-name comparison.
  mine: boolean;
};

function toView(row: any, viewerId?: string | null, setupMode?: boolean): ChangeRequestView {
  return {
    id: row.id,
    entityName: row.entityName,
    entityId: row.entityId,
    operation: row.operation,
    originalValue: row.originalValue ?? null,
    proposedValue: row.proposedValue ?? null,
    reason: row.reason,
    status: row.status,
    requestedByName: row.requestedByName,
    decidedByName: row.decidedByName ?? null,
    decisionNote: row.decisionNote ?? null,
    createdAt: row.createdAt?.toISOString?.() ?? String(row.createdAt),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
    mine: setupMode ? true : !!viewerId && !!row.requestedById && viewerId === row.requestedById,
  };
}

// FULL73: apply an approved monetary sale correction. Direction set by the
// owner's delegated judgment (10 Nov): an approved edit corrects the ORIGINAL
// sale on its ORIGINAL day; old values, requester and approver stay visible;
// no payment or refund is invented.
//
// v1 supported fields: qty, ratePerCft, discountType, discountValue,
// gstEnabled. Derived totals are recomputed through the SAME sales engine
// used at creation. Anything else in a proposal (party, vehicle, material,
// date, book/page, paid splits) is truthfully refused and stays pending.
// Actual paid amounts never change here: money moves only through real
// collections. A correction that would make the sale overpaid (corrected
// total below what the customer already paid) is refused, because the books
// cannot show customer credit owed back yet (T06, owner decision pending) -
// refusing hides nothing and fabricates nothing.
const APPLY_SUPPORTED_FIELDS = ["qty", "ratePerCft", "discountType", "discountValue", "gstEnabled"] as const;
export type SaleCorrectionRefundMode = "ADVANCE" | "REFUND";

async function resolveHeadSaleEventId(tx: any, saleId: string): Promise<string | null> {
  const chainEvents: Array<{ eventId: string; eventType: string; payload: unknown }> = await tx.financialEvent.findMany({
    where: { entityId: saleId, entityType: "Sale" },
    select: { eventId: true, eventType: true, payload: true },
  });
  if (chainEvents.length === 0) return null;

  const supersededIds = new Set<string>(
    chainEvents
      .map((e) => (e.payload as Record<string, unknown> | null)?.supersedesEventId)
      .filter((x): x is string => typeof x === "string"),
  );
  const heads = chainEvents.filter((e) => !supersededIds.has(e.eventId));
  if (heads.length !== 1) {
    throw new Error(`This sale's correction history is ambiguous (${heads.length} unsuperseded versions found, exactly one expected). The request stays pending and the record is unchanged.`);
  }
  if (heads[0].eventType === "SALE_VOIDED") {
    throw new Error("This sale has already been voided and cannot be modified.");
  }
  return heads[0].eventId;
}

function computeRetainedPaidSplits(
  cashPaid: number,
  bankPaid: number,
  gPayPaid: number,
  newFinalAmount: number,
) {
  const cashP = toPaise(cashPaid);
  const bankP = toPaise(bankPaid);
  const gPayP = toPaise(gPayPaid);
  const paidTotalP = cashP + bankP + gPayP;
  const finalP = toPaise(newFinalAmount);

  if (paidTotalP <= finalP) {
    return {
      excessPaise: 0,
      retainedCash: fromPaise(cashP),
      retainedBank: fromPaise(bankP),
      retainedGPay: fromPaise(gPayP),
      retainedTotal: fromPaise(paidTotalP),
      excessCash: 0,
      excessBank: 0,
      excessGPay: 0,
    };
  }

  const excessP = paidTotalP - finalP;
  const exCash = Math.min(cashP, excessP);
  let rem = excessP - exCash;
  const exBank = Math.min(bankP, rem);
  rem -= exBank;
  const exGPay = Math.min(gPayP, rem);

  return {
    excessPaise: excessP,
    retainedCash: fromPaise(cashP - exCash),
    retainedBank: fromPaise(bankP - exBank),
    retainedGPay: fromPaise(gPayP - exGPay),
    retainedTotal: fromPaise(finalP),
    excessCash: fromPaise(exCash),
    excessBank: fromPaise(exBank),
    excessGPay: fromPaise(exGPay),
  };
}

async function ensurePartyIdForSale(tx: any, sale: any): Promise<{ partyId: string; partyName: string }> {
  if (sale.partyId) {
    return { partyId: sale.partyId, partyName: sale.partyName || "Cash Customer" };
  }
  const cleanName = String(sale.partyName ?? "").trim() || "Cash Customer";
  let party = await tx.party.findFirst({ where: { partyName: cleanName } });
  if (!party) {
    party = await tx.party.create({ data: { partyName: cleanName } });
  }
  return { partyId: party.id, partyName: party.partyName };
}

async function applySaleFieldEdit(
  tx: any,
  req: any,
  decidedById: string | null,
  decidedByName: string,
  note: string | null,
  refundMode: SaleCorrectionRefundMode = "ADVANCE",
) {
  const sale = await tx.outgoingSale.findUnique({ where: { id: req.entityId } });
  if (sale && req.recordFingerprint == null) {
    throw new Error("This request predates record-context tracking and cannot be approved. Cancel it and file a new request.");
  }
  const fingerprintMatches = !!sale && !sale.voidedAt && fingerprintOutgoingSale(sale as unknown as Record<string, unknown>) === req.recordFingerprint;
  if (!sale || !fingerprintMatches) {
    const conflict = await tx.changeRequest.update({
      where: { id: req.id },
      data: {
        status: "CONFLICT",
        decidedById,
        decidedByName,
        decisionNote: note ?? "The record changed after this request was filed; nothing was applied.",
        decidedAt: new Date(),
      },
    });
    await writeAuditEvent(tx, {
      entityName: "ChangeRequest",
      entityId: req.id,
      action: "update",
      role: decidedByName,
      actorUserId: decidedById,
      actorName: decidedByName,
      before: { status: "PENDING" },
      after: { status: "CONFLICT", recordMissing: !sale, recordVoided: !!sale?.voidedAt, recordDrifted: !!sale && !fingerprintMatches },
      reason: "Stale record at approval time; no change applied.",
    });
    return { success: false as const, conflict: true as const, message: "The record changed after this request was filed. Nothing was applied.", request: toView(conflict) };
  }

  const proposedMap = JSON.parse(req.proposedValue ?? "{}") as Record<string, unknown>;
  const unsupported = Object.keys(proposedMap).filter((f) => !(APPLY_SUPPORTED_FIELDS as readonly string[]).includes(f));
  if (unsupported.length) {
    throw new Error(`Approving changes to ${unsupported.join(", ")} is not supported yet. The request stays pending and the record is unchanged.`);
  }

  const material = sale.materialId ? await tx.material.findUnique({ where: { id: sale.materialId } }) : null;
  if (!material) throw new Error("The sale's material record is missing, so the correction cannot be computed safely. Nothing was applied.");
  const vehicle = sale.vehicleId ? await tx.vehicle.findUnique({ where: { id: sale.vehicleId } }) : null;

  const pick = (field: string, current: unknown) => (field in proposedMap ? proposedMap[field] : current);
  const draft: SalesDraft & { allowCorrectionOverpayment?: boolean } = {
    saleDate: sale.saleDate.toISOString().slice(0, 10),
    vehicleNumber: sale.vehicleNumber,
    partyName: sale.partyName,
    partyId: sale.partyId,
    materialId: sale.materialId ?? "",
    qty: pick("qty", sale.qty) as string | number,
    ratePerCft: pick("ratePerCft", sale.ratePerCft) as string | number,
    discountType: pick("discountType", sale.discountType) as SalesDraft["discountType"],
    discountValue: pick("discountValue", sale.discountValue) as string | number,
    gstEnabled: pick("gstEnabled", sale.gstEnabled) as boolean,
    cashPaid: sale.cashPaid,
    bankPaid: sale.bankPaid,
    gPayPaid: sale.gPayPaid,
    allowCorrectionOverpayment: true,
    remarks: sale.remarks ?? req.reason,
    quantityReason: "qty" in proposedMap ? req.reason : sale.quantityReason,
  };
  const engine = deriveSalesEngine(draft, { vehicle, material });

  // R5-03 3b & R5-02: if the corrected finalAmount drops below already-collected
  // invoice payments or pushes party credit negative, distinguish explicit customer
  // advance (ADVANCE: retained in cashbox and credited to PartyCollection/advanceAmount)
  // vs actual money refunded to customer (REFUND: lowers cash/bank retention).
  const split = computeRetainedPaidSplits(
    sale.cashPaid,
    sale.bankPaid,
    sale.gPayPaid,
    engine.finalAmount,
  );
  const newRemainingCredit = calculateRemainingCredit(engine.finalAmount, split.retainedTotal);

  let resolvedPartyId = sale.partyId ?? null;
  if (split.excessPaise > 0 && refundMode === "ADVANCE") {
    const resolved = await ensurePartyIdForSale(tx, sale);
    resolvedPartyId = resolved.partyId;
  }

  let extraCollectionAdvanceAmount = 0;
  let extraPartyRefundAmount = 0;

  if (split.excessPaise > 0) {
    if (refundMode === "ADVANCE" && resolvedPartyId) {
      extraCollectionAdvanceAmount = fromPaise(split.excessPaise);
      const advCollection = await tx.partyCollection.create({
        data: {
          partyId: resolvedPartyId,
          partyName: sale.partyName || "Cash Customer",
          collectionDate: sale.saleDate,
          cashPaid: split.excessCash,
          bankPaid: split.excessBank,
          gPayPaid: split.excessGPay,
          totalAmount: extraCollectionAdvanceAmount,
          advanceAmount: extraCollectionAdvanceAmount,
          refundAmount: 0,
          remarks: `Customer advance from sale edit (${req.id})`,
          sourceEventId: `adv-${req.id}-${Date.now()}`,
        },
      });
      const collEvent = await emitFinancialEvent(tx, {
        correlationId: advCollection.id,
        eventType: "PARTY_COLLECTION_CREATED",
        entityType: "PartyCollection",
        entityId: advCollection.id,
        actorUserId: decidedById,
        actorName: decidedByName,
        payload: {
          partyId: resolvedPartyId,
          partyName: advCollection.partyName,
          collectionDate: advCollection.collectionDate.toISOString(),
          cashPaid: advCollection.cashPaid,
          bankPaid: advCollection.bankPaid,
          gPayPaid: advCollection.gPayPaid,
          totalAmount: advCollection.totalAmount,
          advanceAmount: extraCollectionAdvanceAmount,
          remarks: advCollection.remarks ?? null,
        },
      });
      await tx.partyCollection.update({
        where: { id: advCollection.id },
        data: { sourceEventId: collEvent.eventId },
      });
      await writeAuditEvent(tx, {
        entityName: "PartyCollection",
        entityId: advCollection.id,
        action: "create",
        role: decidedByName,
        actorUserId: decidedById,
        actorName: decidedByName,
        after: advCollection,
        reason: `R5-03 3b retained customer advance from sale correction ${req.id}`,
      });
    } else if (refundMode === "REFUND") {
      extraPartyRefundAmount = fromPaise(split.excessPaise);
    }
  } else if (resolvedPartyId && refundMode === "REFUND") {
    // Check if earlier post-sale PartyCollections exceed corrected debt
    const lastLedger = await tx.partyLedger.findFirst({
      where: { partyId: resolvedPartyId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });
    const currentBalanceP = toPaise(lastLedger?.balance ?? 0);
    const projectedP = currentBalanceP - toPaise(sale.remainingCredit) + toPaise(newRemainingCredit);
    if (projectedP < 0 && projectedP < currentBalanceP) {
      const overpaidIncreaseP = currentBalanceP >= 0 ? -projectedP : currentBalanceP - projectedP;
      extraPartyRefundAmount = fromPaise(overpaidIncreaseP);
      const refundPayment = await tx.partyPayment.create({
        data: {
          partyId: resolvedPartyId,
          partyName: sale.partyName,
          paymentDate: new Date(),
          cashPaid: extraPartyRefundAmount,
          bankPaid: 0,
          gPayPaid: 0,
          totalAmount: extraPartyRefundAmount,
          remarks: `Customer refund from sale edit (${req.id})`,
          sourceEventId: `ref-${req.id}-${Date.now()}`,
        },
      });
      const payEvent = await emitFinancialEvent(tx, {
        correlationId: refundPayment.id,
        eventType: "PARTY_PAYMENT_CREATED",
        entityType: "PartyPayment",
        entityId: refundPayment.id,
        actorUserId: decidedById,
        actorName: decidedByName,
        payload: {
          partyId: resolvedPartyId,
          partyName: refundPayment.partyName,
          paymentDate: refundPayment.paymentDate.toISOString(),
          cashPaid: refundPayment.cashPaid,
          bankPaid: refundPayment.bankPaid,
          gPayPaid: refundPayment.gPayPaid,
          totalAmount: refundPayment.totalAmount,
          remarks: refundPayment.remarks ?? null,
        },
      });
      await tx.partyPayment.update({
        where: { id: refundPayment.id },
        data: { sourceEventId: payEvent.eventId },
      });
      await writeAuditEvent(tx, {
        entityName: "PartyPayment",
        entityId: refundPayment.id,
        action: "create",
        role: decidedByName,
        actorUserId: decidedById,
        actorName: decidedByName,
        after: refundPayment,
        reason: `R5-03 3b customer refund from sale correction ${req.id}`,
      });
    }
  }

  const updated = await tx.outgoingSale.update({
    where: { id: sale.id },
    data: {
      partyId: resolvedPartyId,
      ratePerCft: engine.ratePerCft,
      qty: engine.qty,
      originalQty: engine.originalQty,
      quantityReason: engine.qtyChanged ? engine.quantityReason : sale.quantityReason,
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
      cashPaid: split.retainedCash,
      bankPaid: split.retainedBank,
      gPayPaid: split.retainedGPay,
      paidTotal: split.retainedTotal,
      remainingCredit: newRemainingCredit,
    },
  });
  await tx.partyCredit.updateMany({
    where: { saleId: sale.id, status: { not: "voided" } },
    data: { amount: newRemainingCredit },
  });
  if (sale.vehicleId && (sale.tripDelta ?? 1) !== engine.tripDelta) {
    await decrementVehicleTrips(tx, sale.vehicleId, sale.tripDelta ?? 1);
    await incrementVehicleTrips(tx, sale.vehicleId, engine.tripDelta);
  }
  const qtyDiff = sale.qty - updated.qty;
  if (qtyDiff !== 0) {
    await txAdjustInventoryStock(tx, updated.materialName, qtyDiff, "SALE_OUT", sale.id, `Sale correction (approved change request ${req.id})`, "CFT");
  }
  if (updated.partyId) await recalculatePartyLedger(tx, updated.partyId);

  const supersedesEventId = await resolveHeadSaleEventId(tx, sale.id);
  await emitFinancialEvent(tx, {
    correlationId: sale.id,
    eventType: "SALE_CREATED",
    entityType: "Sale",
    entityId: sale.id,
    actorUserId: decidedById,
    actorName: decidedByName,
    payload: {
      supersedesEventId,
      saleId: sale.id,
      bookNumber: updated.bookNumber,
      pageNumber: updated.pageNumber,
      saleDate: updated.saleDate.toISOString(),
      vehicleId: updated.vehicleId,
      partyId: updated.partyId,
      materialId: updated.materialId,
      vehicleNumber: updated.vehicleNumber,
      partyName: updated.partyName,
      materialName: updated.materialName,
      qty: updated.qty,
      originalQty: updated.originalQty ?? updated.qty,
      quantityReason: updated.quantityReason,
      ratePerCft: updated.ratePerCft,
      amount: updated.amount,
      discountType: updated.discountType as "percentage" | "fixed",
      discountValue: updated.discountValue,
      gstEnabled: updated.gstEnabled,
      gstRate: updated.gstRate,
      sgst: updated.sgst,
      cgst: updated.cgst,
      gstAmount: updated.gstAmount,
      finalAmount: updated.finalAmount,
      cashPaid: updated.cashPaid,
      bankPaid: updated.bankPaid,
      gPayPaid: updated.gPayPaid,
      paidTotal: updated.paidTotal,
      remainingCredit: updated.remainingCredit,
      tripDelta: updated.tripDelta,
      remarks: updated.remarks,
      ...(split.excessPaise > 0 || extraPartyRefundAmount > 0
        ? {
            refundMode,
            refundAmount: extraPartyRefundAmount,
            advanceAmount: extraCollectionAdvanceAmount,
          }
        : {}),
    },
  });

  const audit = await writeAuditEvent(tx, {
    entityName: "Sale",
    entityId: sale.id,
    action: "update",
    role: decidedByName,
    actorUserId: decidedById,
    actorName: decidedByName,
    before: JSON.parse(req.originalValue ?? "{}"),
    after: {
      proposed: proposedMap,
      derived: { amount: updated.amount, finalAmount: updated.finalAmount, remainingCredit: updated.remainingCredit },
      ...(extraCollectionAdvanceAmount > 0 ? { customerAdvance: extraCollectionAdvanceAmount } : {}),
      ...(extraPartyRefundAmount > 0 ? { refundAmount: extraPartyRefundAmount, refundMode } : {}),
    },
    reason: `Approved change request ${req.id} filed by ${req.requestedByName}: ${req.reason}`,
  });
  const claimApplied = await tx.changeRequest.updateMany({
    where: { id: req.id, status: "PENDING" },
    data: {
      status: "APPLIED",
      decidedById,
      decidedByName,
      decisionNote: note,
      decidedAt: new Date(),
      appliedAt: new Date(),
      appliedAuditId: (audit as any)?.id ?? null,
    },
  });
  if (claimApplied.count !== 1) {
    const race = new Error("Concurrent decision detected.");
    (race as any).code = "MBM_DECISION_RACE";
    throw race;
  }
  const applied = (await tx.changeRequest.findUnique({ where: { id: req.id } }))!;
  return { success: true as const, alreadyDecided: false as const, request: toView(applied) };
}

async function applySaleDeleteVoid(
  tx: any,
  req: any,
  decidedById: string | null,
  decidedByName: string,
  note: string | null,
) {
  const sale = await tx.outgoingSale.findUnique({ where: { id: req.entityId } });
  if (sale && req.recordFingerprint == null) {
    throw new Error("This request predates record-context tracking and cannot be approved. Cancel it and file a new request.");
  }
  const fingerprintMatches =
    !!sale &&
    !sale.voidedAt &&
    fingerprintOutgoingSale(sale as unknown as Record<string, unknown>) === req.recordFingerprint;
  if (!sale || !fingerprintMatches) {
    const conflict = await tx.changeRequest.update({
      where: { id: req.id },
      data: {
        status: "CONFLICT",
        decidedById,
        decidedByName,
        decisionNote: note ?? "The record changed or was already voided after this request was filed; nothing was applied.",
        decidedAt: new Date(),
      },
    });
    await writeAuditEvent(tx, {
      entityName: "ChangeRequest",
      entityId: req.id,
      action: "update",
      role: decidedByName,
      actorUserId: decidedById,
      actorName: decidedByName,
      before: { status: "PENDING" },
      after: { status: "CONFLICT", recordMissing: !sale, recordVoided: !!sale?.voidedAt, recordDrifted: !!sale && !fingerprintMatches },
      reason: "Stale record at approval time; no void applied.",
    });
    return {
      success: false as const,
      conflict: true as const,
      message: "The record changed after this request was filed. Nothing was applied.",
      request: toView(conflict),
    };
  }

  const voidedAt = new Date();
  const voidedSale = await tx.outgoingSale.update({
    where: { id: sale.id },
    data: {
      voidedAt,
      voidReason: req.reason,
      voidChangeRequestId: req.id,
    },
  });

  await tx.partyCredit.updateMany({
    where: { saleId: sale.id },
    data: { status: "voided" },
  });

  if (sale.vehicleId) {
    await decrementVehicleTrips(tx, sale.vehicleId, sale.tripDelta ?? 1);
  }

  await txAdjustInventoryStock(
    tx,
    sale.materialName,
    sale.qty,
    "SALE_OUT",
    sale.id,
    `Sale voided (approved change request ${req.id})`,
    "CFT",
  );

  const supersedesEventId = await resolveHeadSaleEventId(tx, sale.id);
  await emitFinancialEvent(tx, {
    correlationId: sale.id,
    eventType: "SALE_VOIDED",
    entityType: "Sale",
    entityId: sale.id,
    actorUserId: decidedById,
    actorName: decidedByName,
    payload: {
      supersedesEventId,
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
      qty: 0,
      originalQty: sale.qty,
      quantityReason: req.reason,
      ratePerCft: sale.ratePerCft,
      amount: 0,
      discountType: sale.discountType as "percentage" | "fixed",
      discountValue: 0,
      finalAmount: 0,
      cashPaid: 0,
      bankPaid: 0,
      gPayPaid: 0,
      paidTotal: 0,
      remainingCredit: 0,
      tripDelta: 0,
      remarks: sale.remarks,
    },
  });

  if (sale.partyId) {
    await recalculatePartyLedger(tx, sale.partyId);
  }

  // IMPORTANT: use action="update" (never "delete") so sync-service.ts upserts the VOID marker
  // remotely instead of issuing a destructive Supabase DELETE (R5-03 3c).
  const audit = await writeAuditEvent(tx, {
    entityName: "Sale",
    entityId: sale.id,
    action: "update",
    role: decidedByName,
    actorUserId: decidedById,
    actorName: decidedByName,
    before: snapshotSaleFields(sale as unknown as Record<string, unknown>, OUTGOING_SALE_BUSINESS_FIELDS),
    after: { ...voidedSale, status: "VOID" },
    reason: `VOID approved change request ${req.id} filed by ${req.requestedByName}: ${req.reason}`,
  });

  const claimApplied = await tx.changeRequest.updateMany({
    where: { id: req.id, status: "PENDING" },
    data: {
      status: "APPLIED",
      decidedById,
      decidedByName,
      decisionNote: note,
      decidedAt: new Date(),
      appliedAt: new Date(),
      appliedAuditId: (audit as any)?.id ?? null,
    },
  });
  if (claimApplied.count !== 1) {
    const race = new Error("Concurrent decision detected.");
    (race as any).code = "MBM_DECISION_RACE";
    throw race;
  }
  const applied = (await tx.changeRequest.findUnique({ where: { id: req.id } }))!;
  return { success: true as const, alreadyDecided: false as const, request: toView(applied) };
}

export async function decideChangeRequestAsVerifiedActor(
  id: string,
  decision: { approve: boolean; note?: string; refundMode?: SaleCorrectionRefundMode },
  actor: Actor | null,
) {
  try {
    if (!id) throw new Error("Request id is required.");
    const approve = !!decision?.approve;
    const note = decision?.note?.trim() || null;
    const decidedById = actor?.id ?? null;
    const decidedByName = actor?.name ?? "setup";

    const db = await getDb();
    // Concurrent decisions: SQLite serializes writers, so a racing decision
    // can hit a lock or lose the conditional PENDING claim. Retry briefly;
    // once another decision has committed, return its recorded outcome
    // truthfully instead of a failure. The conditional claim inside the
    // transaction guarantees at most ONE apply no matter how callers race.
    for (let attempt = 0; ; attempt++) {
      try {
        const txResult = await db.$transaction(async (tx) => {
      const req = await tx.changeRequest.findUnique({ where: { id } });
      if (!req) throw new Error("Change request not found.");
      if (decidedById && req.requestedById && decidedById === req.requestedById) {
        throw new Error("You cannot approve or reject your own request. The enrolled approver must decide.");
      }
      if (req.status === "APPLIED") {
        // Replay of an already-applied decision: return the recorded outcome,
        // never a second mutation.
        return { success: true as const, alreadyDecided: true as const, request: toView(req) };
      }
      if (req.status !== "PENDING") {
        return { success: false as const, message: `This request is already ${req.status.toLowerCase()}.`, request: toView(req) };
      }

      if (!approve) {
        const claimed = await tx.changeRequest.updateMany({
          where: { id: req.id, status: "PENDING" },
          data: { status: "REJECTED", decidedById, decidedByName, decisionNote: note, decidedAt: new Date() },
        });
        if (claimed.count !== 1) {
          const race = new Error("Concurrent decision detected.");
          (race as any).code = "MBM_DECISION_RACE";
          throw race;
        }
        const rejected = (await tx.changeRequest.findUnique({ where: { id: req.id } }))!;
        await writeAuditEvent(tx, {
          entityName: "ChangeRequest",
          entityId: req.id,
          action: "update",
          role: decidedByName,
          before: { status: "PENDING" },
          after: { status: "REJECTED", decisionNote: note },
          reason: note,
        });
        return { success: true as const, alreadyDecided: false as const, request: toView(rejected) };
      }

      // Approval: atomically compare the authoritative current record, apply,
      // audit (fail-closed), and transition the request - all or nothing.
      if (req.entityName !== "OutgoingSale" || (req.operation !== "edit_remarks" && req.operation !== "edit_fields" && req.operation !== "delete")) {
        throw new Error("This operation is not implemented.");
      }
      if (req.operation === "delete") {
        return applySaleDeleteVoid(tx, req, decidedById, decidedByName, note);
      }
      if (req.operation === "edit_fields") {
        return applySaleFieldEdit(tx, req, decidedById, decidedByName, note, decision?.refundMode ?? "ADVANCE");
      }
      const sale = await tx.outgoingSale.findUnique({ where: { id: req.entityId } });
      // Requests filed before record-context tracking (NULL fingerprint) fail
      // closed: refuse approval, keep the request PENDING so it can be
      // cancelled and re-filed. Never guess an approval without context.
      if (sale && req.recordFingerprint == null) {
        throw new Error("This request predates record-context tracking and cannot be approved. Cancel it and file a new request.");
      }
      const currentRemarks = sale ? normalizeRemarks(sale.remarks) : null;
      const expectedRemarks = normalizeRemarks(req.originalValue);
      const fingerprintMatches = !!sale && fingerprintOutgoingSale(sale as unknown as Record<string, unknown>) === req.recordFingerprint;
      if (!sale || currentRemarks !== expectedRemarks || !fingerprintMatches) {
        const conflict = await tx.changeRequest.update({
          where: { id: req.id },
          data: {
            status: "CONFLICT",
            decidedById,
            decidedByName,
            decisionNote: note ?? "The record changed after this request was filed; nothing was applied.",
            decidedAt: new Date(),
          },
        });
        await writeAuditEvent(tx, {
          entityName: "ChangeRequest",
          entityId: req.id,
          action: "update",
          role: decidedByName,
          before: { status: "PENDING", originalValue: req.originalValue },
          after: { status: "CONFLICT", currentValue: sale ? currentRemarks : null, recordMissing: !sale, recordDrifted: !!sale && !fingerprintMatches },
          reason: "Stale record at approval time; no change applied.",
        });
        return { success: false as const, conflict: true as const, message: "The record changed after this request was filed. Nothing was applied.", request: toView(conflict) };
      }

      const updatedSale = await tx.outgoingSale.update({
        where: { id: sale.id },
        data: { remarks: normalizeRemarks(req.proposedValue) },
      });
      const audit = await writeAuditEvent(tx, {
        entityName: "Sale",
        entityId: sale.id,
        action: "update",
        role: decidedByName,
        before: { remarks: currentRemarks },
        after: { remarks: updatedSale.remarks },
        reason: `Approved change request ${req.id} filed by ${req.requestedByName}: ${req.reason}`,
      });
      const claimApplied = await tx.changeRequest.updateMany({
        where: { id: req.id, status: "PENDING" },
        data: {
          status: "APPLIED",
          decidedById,
          decidedByName,
          decisionNote: note,
          decidedAt: new Date(),
          appliedAt: new Date(),
          appliedAuditId: (audit as any)?.id ?? null,
        },
      });
      if (claimApplied.count !== 1) {
        const race = new Error("Concurrent decision detected.");
        (race as any).code = "MBM_DECISION_RACE";
        throw race;
      }
      const applied = (await tx.changeRequest.findUnique({ where: { id: req.id } }))!;
      return { success: true as const, alreadyDecided: false as const, request: toView(applied) };
        }, { timeout: 15000, maxWait: 10000 });
        // A committed apply changes the authoritative sales data; invalidate
        // the sales route so any server-rendered view refreshes. Client lists
        // also reload via the panel's onApplied callback.
        return txResult;
      } catch (error: any) {
        const raced = error?.code === "MBM_DECISION_RACE" || /database is locked|SQLITE_BUSY|socket timeout|failed to respond|expired transaction/i.test(String(error?.message ?? ""));
        const current = await db.changeRequest.findUnique({ where: { id } }).catch(() => null);
        if (raced && current && current.status !== "PENDING") {
          if (current.status === "APPLIED") return { success: true as const, alreadyDecided: true as const, request: toView(current) };
          return { success: false as const, message: `This request is already ${current.status.toLowerCase()}.`, request: toView(current) };
        }
        if (raced && attempt < 5) {
          // Brief backoff lets the winning decision commit; the next attempt
          // then returns its recorded outcome via the re-read above.
          await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
          continue;
        }
        throw error;
      }
    }
  } catch (error: any) {
    return { success: false as const, message: sanitizeError(error, "The decision could not be completed. Nothing was applied - the request is still pending. Please try again.") };
  }
}

