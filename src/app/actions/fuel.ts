"use server";



import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/prisma";
import { triggerAutoSync } from "@/lib/sync/auto-sync";
import { writeAuditEvent } from "@/lib/domain";
import { emitFinancialEvent } from "@/lib/domain/financial-events";
import { projectDayBookExpense, recalculateDayBook, getOrCreateDayBook } from "@/lib/domain/daybook";
import {
  appendSupersedingExpenseEvent,
  cleanupExpenseFinancialHistory,
} from "@/lib/domain/daybook/expense-history";
import { verifyEditPassword, requireActor } from "@/app/actions/auth";
import { sanitizeError } from "@/lib/utils/sanitize-error";

const dateTimeKeys = new Set(["createdAt", "updatedAt", "saleDate", "date", "expectedDueDate"]);

function serialize<T>(value: T): T {
  if (value instanceof Date) { try { return value.toISOString() as T; } catch { return null as unknown as T; } }
  if (Array.isArray(value)) return value.map((item) => serialize(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        entry instanceof Date || dateTimeKeys.has(key) ? serialize(entry) : serialize(entry),
      ]),
    ) as T;
  }
  return value;
}

function parseNumber(value: string | number | null | undefined, label: string, required = true) {
  if (value === null || value === undefined || value === "") {
    if (required) throw new Error(`${label} is required.`);
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a valid number.`);
  return number;
}

function parseDateInput(value?: string | null) {
  if (!value) return new Date();
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) throw new Error("Date is invalid.");
  return date;
}

async function runTx<T>(txFn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const db = await getDb();
  try {
    return await db.$transaction(txFn);
  } finally {
    // Fire-and-forget: don't block the server action response with sync
    setTimeout(() => triggerAutoSync().catch(console.error), 0);
  }
}


export async function listFuelPurchases() {
  const db = await getDb();
  const rows = await db.fuelPurchase.findMany({
    orderBy: { date: "desc" },
    include: { vehicle: true }
  });
  return serialize(rows);
}


export async function saveFuelPurchase(input: any, pin?: string, sessionToken?: string) {
  const actor = await requireActor(sessionToken);
  const actorName = actor?.name ?? "system";
  // An edit moves Day Book money through the mirrored expense, so it needs the
  // same server-side PIN boundary as sale, boulder and expense edits. A
  // client-side check alone is not an access boundary.
  if (input?.id) {
    if (!pin) throw new Error("Admin PIN is required to edit records.");
    if (!(await verifyEditPassword(pin))) throw new Error("Invalid Admin PIN");
  }
  const amount = parseNumber(input.amount, "Amount") || 0;
  const paidAmount = parseNumber(input.paidAmount, "Paid Amount", false) || 0;
  const creditAmount = amount - paidAmount;
  
  const pricePerLitre = parseNumber(input.pricePerLitre, "Price per litre", false) ?? null;
  const qtyLitre = parseNumber(input.qtyLitre, "Quantity", false) ?? null;
  const date = parseDateInput(input.date);
  
  const data = {
    date,
    fuelType: input.fuelType,
    pricePerLitre,
    qtyLitre,
    amount,
    paidAmount,
    creditAmount,
    isCan: input.isCan,
    vehicleId: input.vehicleId || null,
    vehicleNumber: input.vehicleNumber || null,
  };

  return serialize(await runTx(async (tx) => {
    let row;
    if (input.id) {
      const before = await tx.fuelPurchase.findUnique({ where: { id: input.id } });
      row = await tx.fuelPurchase.update({ where: { id: input.id }, data });
      await writeAuditEvent(tx, {
        entityName: "FuelPurchase",
        entityId: row.id,
        action: "update",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before,
        after: row,
      });

      const expense = await tx.expense.findUnique({ where: { sourceEventId: before!.sourceEventId } });
      if (expense) {
        const updatedExpense = await tx.expense.update({
          where: { id: expense.id },
          data: {
            expenseDate: date,
            amount: paidAmount > 0 ? paidAmount : amount,
            vehicleId: input.vehicleId || null,
            vehicleNumber: input.vehicleNumber || null,
          },
        });

        await appendSupersedingExpenseEvent(tx, {
          entityId: expense.id,
          dayBookDate: input.date || date.toISOString(),
          payload: {
            expenseDate: date.toISOString(),
            expenseType: updatedExpense.expenseType,
            amount: updatedExpense.amount,
            paymentMode: updatedExpense.paymentMode,
            vehicleId: updatedExpense.vehicleId,
            vehicleNumber: updatedExpense.vehicleNumber,
            description: updatedExpense.description,
          },
          actorUserId: actor?.id ?? null,
          actorName,
        });
      }
    } else {
      const eventId = crypto.randomUUID();
      row = await tx.fuelPurchase.create({
        data: { ...data, sourceEventId: eventId }
      });
      await writeAuditEvent(tx, {
        entityName: "FuelPurchase",
        entityId: row.id,
        action: "create",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before: null,
        after: row,
      });

      // Automatically push to Expense
      const expenseAmount = paidAmount > 0 ? paidAmount : amount;
      const expenseRow = await tx.expense.create({
        data: {
          expenseDate: date,
          expenseType: input.fuelType,
          amount: expenseAmount,
          paymentMode: "CASH",
          vehicleId: input.vehicleId || null,
          vehicleNumber: input.vehicleNumber || null,
          description: `Fuel Purchase ${input.isCan ? '(CAN)' : ''}`,
          sourceEventId: eventId
        }
      });
      
      const financialEvent = await emitFinancialEvent(tx, {
        correlationId: expenseRow.id,
        eventType: "EXPENSE_CREATED",
        entityType: "Expense",
        entityId: expenseRow.id,
        actorUserId: actor?.id ?? null,
        actorName,
        payload: { ...expenseRow, expenseDate: date.toISOString() }
      });

      const dayBook = await getOrCreateDayBook(tx, input.date || date.toISOString());

      const projected = projectDayBookExpense(financialEvent, dayBook.id);
      await tx.dayBookExpenseEntry.upsert({
        where: { sourceEventId: projected.sourceEventId },
        update: projected,
        create: projected,
      });
      await recalculateDayBook(tx, dayBook);
    }

    return row;
  }));
}


export async function deleteFuelPurchase(id: string, pin?: string, sessionToken?: string) {
  try {
    // Fail closed BEFORE any transactional work: once enrollment is complete a
    // valid session is mandatory, and the refusal returns as a normal failure
    // instead of an uncaught throw.
    const actor = await requireActor(sessionToken);
    const actorName = actor?.name ?? "system";
    if (!pin || !(await verifyEditPassword(pin, "delete"))) {
      throw new Error("Invalid delete PIN");
    }
    return serialize(await runTx(async (tx: Prisma.TransactionClient) => {
      const row = await tx.fuelPurchase.findUnique({ where: { id } });
      if (!row) throw new Error("Fuel purchase not found");
      
      const expense = await tx.expense.findUnique({ where: { sourceEventId: row.sourceEventId } });
      if (expense) {
        await cleanupExpenseFinancialHistory(tx, {
          expenseId: expense.id,
          candidateSourceIds: [expense.sourceEventId, row.sourceEventId],
        });
        await tx.expense.delete({ where: { id: expense.id } });
      }
      
      await tx.fuelPurchase.delete({ where: { id } });
      // 9bu F-4: fail-closed audit — if the audit event cannot be written,
      // the transaction rolls back and nothing is deleted.
      await writeAuditEvent(tx, {
        entityName: "FuelPurchase",
        entityId: id,
        action: "delete",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before: row,
        after: null,
      });
      return row;
    }));
  } catch (error) {
    return { success: false, error: sanitizeError(error) };
  }
}




