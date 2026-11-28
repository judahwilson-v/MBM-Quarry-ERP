import type { Prisma } from "@prisma/client";
import { createFinancialEvent, type ExpensePayload } from "@/lib/domain/financial-events";
import { getOrCreateDayBook, recalculateDayBook } from "./service";
import { projectDayBookExpense } from "./projector";

/**
 * Appends an immutable superseding EXPENSE_CREATED FinancialEvent instead of
 * mutating existing events in place (F04), then updates the DayBookExpenseEntry
 * target to the new head eventId and recalculates affected DayBooks.
 */
export async function appendSupersedingExpenseEvent(
  tx: Prisma.TransactionClient,
  params: {
    entityId: string;
    dayBookDate: string | Date;
    payload: Omit<ExpensePayload, "supersedesEventId">;
    actorUserId?: string | null;
    actorName?: string | null;
  }
) {
  const existingEvents = await tx.financialEvent.findMany({
    where: { entityType: "Expense", entityId: params.entityId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (existingEvents.length === 0) return null;

  const supersededIds = new Set(
    existingEvents
      .map((e) => (e.payload as any)?.supersedesEventId)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );
  const headEvent =
    existingEvents.filter((e) => !supersededIds.has(e.eventId)).at(-1) ??
    existingEvents[existingEvents.length - 1];

  const nextEvent = await createFinancialEvent(tx, {
    correlationId: params.entityId,
    eventType: "EXPENSE_CREATED",
    entityType: "Expense",
    entityId: params.entityId,
    actorUserId: params.actorUserId ?? null,
    actorName: params.actorName ?? null,
    payload: {
      ...params.payload,
      supersedesEventId: headEvent.eventId,
    },
  });

  const knownEventIds = existingEvents.map((e) => e.eventId);
  const previousProjection = await tx.dayBookExpenseEntry.findFirst({
    where: { sourceEventId: { in: knownEventIds } },
  });

  const dayBook = await getOrCreateDayBook(tx, params.dayBookDate);
  const projected = projectDayBookExpense(nextEvent, dayBook.id);

  if (previousProjection) {
    await tx.dayBookExpenseEntry.update({
      where: { id: previousProjection.id },
      data: projected,
    });
  } else {
    await tx.dayBookExpenseEntry.upsert({
      where: { sourceEventId: projected.sourceEventId },
      update: projected,
      create: projected,
    });
  }

  await recalculateDayBook(tx, dayBook);
  if (previousProjection && previousProjection.dayBookId !== dayBook.id) {
    const previousBook = await tx.dayBook.findUnique({
      where: { id: previousProjection.dayBookId },
    });
    if (previousBook) await recalculateDayBook(tx, previousBook);
  }

  return nextEvent;
}

/**
 * Deletes all DayBookExpenseEntry projections and FinancialEvent rows linked to
 * an Expense (across any superseded chain revisions or legacy sourceEventId links)
 * and recalculates all affected DayBooks (ISS-11 closure).
 */
export async function cleanupExpenseFinancialHistory(
  tx: Prisma.TransactionClient,
  params: {
    expenseId: string;
    candidateSourceIds?: Array<string | null | undefined>;
  }
) {
  const financialEvents = await tx.financialEvent.findMany({
    where: { entityId: params.expenseId },
  });
  const sourceIds = [
    ...new Set(
      [
        params.expenseId,
        ...(params.candidateSourceIds ?? []),
        ...financialEvents.map((e) => e.eventId),
      ].filter((id): id is string => Boolean(id))
    ),
  ];

  const projections =
    sourceIds.length > 0
      ? await tx.dayBookExpenseEntry.findMany({
          where: { sourceEventId: { in: sourceIds } },
        })
      : [];

  if (sourceIds.length > 0) {
    await tx.dayBookExpenseEntry.deleteMany({
      where: { sourceEventId: { in: sourceIds } },
    });
  }
  if (financialEvents.length > 0) {
    await tx.financialEvent.deleteMany({
      where: { id: { in: financialEvents.map((e) => e.id) } },
    });
  }

  const affectedBookIds = [...new Set(projections.map((p) => p.dayBookId))];
  if (affectedBookIds.length > 0) {
    const affectedBooks = await tx.dayBook.findMany({
      where: { id: { in: affectedBookIds } },
    });
    for (const dayBook of affectedBooks) {
      await recalculateDayBook(tx, dayBook);
    }
  }
}
