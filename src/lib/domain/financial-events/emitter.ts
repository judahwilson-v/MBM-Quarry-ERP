import type { Prisma } from "@prisma/client";
import { createFinancialEvent } from "./service";
import type { FinancialEventInput } from "./types";
import { projectLedgerFromFinancialEvent } from "../ledger";
import { getOrCreateDayBook, recalculateDayBook } from "../daybook";

export async function emitFinancialEvent(tx: Prisma.TransactionClient, input: FinancialEventInput) {
  const event = await createFinancialEvent(tx, input);
  
  // Project Ledger instantly
  const ledgerEntry = await projectLedgerFromFinancialEvent(tx, event);
  
  // Recalculate daybook if ledger entry created or if a Sale void event supersedes one
  const entryDate =
    ledgerEntry?.entryDate ??
    (event.eventType === "SALE_VOIDED" && (event.payload as any)?.saleDate
      ? new Date(String((event.payload as any).saleDate))
      : null);
  if (entryDate && !Number.isNaN(entryDate.getTime())) {
    const dayBook = await getOrCreateDayBook(tx, entryDate.toISOString());
    await recalculateDayBook(tx, dayBook);
  }
  
  return event;
}
