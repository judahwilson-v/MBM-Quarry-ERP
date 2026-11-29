"use server";



import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/prisma";
import { triggerAutoSync } from "@/lib/sync/auto-sync";
import { addDayBookExpense, rebuildDayBook, setDayBookOpeningBalances } from "@/lib/domain/daybook";
import { businessDateKey } from "@/lib/domain/daybook/business-date";
import { writeAuditEvent } from "@/lib/domain";
import { requireActor } from "@/app/actions/auth";
import { requireControlActor } from "@/lib/identity/control";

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

function dateOnly(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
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

export async function getTodayForInput() {
  return dateOnly(new Date());
}

export async function saveDayBookOpeningBalances(input: any, sessionToken?: string | null) {
  // R5-07: Changing opening cash or bank balances requires owner-level approval once enrolled.
  const actor = await requireControlActor(sessionToken);
  const actorName = actor?.name ?? "system";
  const openingCashBalance = parseNumber(input.openingCashBalance, "Opening cash balance") ?? 0;
  const openingBankBalance = parseNumber(input.openingBankBalance, "Opening bank balance") ?? 0;
  return serialize(
    await runTx(async (tx: Prisma.TransactionClient) => {
      const dayKey = businessDateKey(input.businessDate);
      const before = await tx.dayBook.findUnique({ where: { businessDate: dayKey } });
      const updated = await setDayBookOpeningBalances(tx, {
        businessDate: input.businessDate,
        openingCashBalance,
        openingBankBalance,
      });
      await writeAuditEvent(tx, {
        entityName: "DayBook",
        entityId: updated.id,
        action: before ? "update" : "create",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before: before
          ? {
              businessDate: before.businessDate,
              openingCashBalance: before.openingCashBalance,
              openingBankBalance: before.openingBankBalance,
            }
          : null,
        after: {
          businessDate: updated.businessDate,
          openingCashBalance: updated.openingCashBalance,
          openingBankBalance: updated.openingBankBalance,
        },
      });
      return updated;
    }),
  );
}

export async function saveDayBookExpense(input: any, sessionToken?: string | null) {
  const actor = await requireActor(sessionToken);
  const actorName = actor?.name ?? "system";
  const amount = parseNumber(input.amount, "Expense amount") ?? 0;
  if (amount <= 0) throw new Error("Expense amount must be greater than 0.");
  return serialize(
    await runTx(async (tx: Prisma.TransactionClient) => {
      const updated = await addDayBookExpense(tx, {
        businessDate: input.businessDate,
        expenseType: input.expenseType,
        sourceKind: "MANUAL_CASH",
        paymentMode: "CASH",
        amount,
        description: input.description,
      });
      await writeAuditEvent(tx, {
        entityName: "DayBookExpense",
        entityId: updated.id,
        action: "create",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        before: null,
        after: {
          businessDate: input.businessDate,
          expenseType: input.expenseType,
          amount,
          description: input.description ?? null,
        },
      });
      return updated;
    }),
  );
}

export async function rebuildBusinessDayBook(businessDate?: string, sessionToken?: string | null) {
  const actor = await requireControlActor(sessionToken);
  const actorName = actor?.name ?? "system";
  return serialize(
    await runTx(async (tx: Prisma.TransactionClient) => {
      const count = await rebuildDayBook(tx, businessDate);
      await writeAuditEvent(tx, {
        entityName: "DayBook",
        entityId: businessDate ?? "all",
        action: "update",
        role: actorName,
        actorUserId: actor?.id ?? null,
        actorName,
        after: { rebuiltBooks: count, businessDate: businessDate ?? "all" },
      });
      return count;
    }),
  );
}


