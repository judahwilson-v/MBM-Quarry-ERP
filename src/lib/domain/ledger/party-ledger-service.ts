import { Prisma } from "@prisma/client";
import { toPaise, fromPaise } from "@/lib/domain/money";

export async function recalculatePartyLedger(tx: Prisma.TransactionClient, partyId: string) {
  const party = await tx.party.findUnique({ where: { id: partyId } });
  if (!party) return;

  // 1. Clear existing ledger for this party
  await tx.partyLedger.deleteMany({ where: { partyId } });

  // 2. Fetch active (non-voided) transactions
  const sales = await tx.outgoingSale.findMany({
    where: { partyId, voidedAt: null },
  });
  const boulders = await tx.incomingBoulder.findMany({ where: { partyId } });
  const collections = await tx.partyCollection.findMany({ where: { partyId } });
  const payments = await tx.partyPayment.findMany({ where: { partyId } });

  // 3. Map to standard ledger entries
  const rawEntries: Array<{
    date: Date;
    time?: string | null;
    type: string;
    refId: string;
    description: string;
    paymentMethod?: string | null;
    debitPaise: number;
    creditPaise: number;
    createdAt: Date;
  }> = [];

  for (const sale of sales) {
    const creditPaise = toPaise(sale.remainingCredit);
    if (creditPaise > 0) {
      rawEntries.push({
        date: sale.saleDate,
        time: sale.saleDate.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        type: "SALE",
        refId: sale.id,
        description: `Sale ${sale.bookNumber ? sale.bookNumber + "/" + sale.pageNumber : ""} (${sale.materialName} - ${sale.vehicleNumber})`,
        debitPaise: creditPaise, // Customer owes us
        creditPaise: 0,
        createdAt: sale.createdAt,
      });
    }
  }

  for (const boulder of boulders) {
    const creditPaise = toPaise(boulder.remainingCredit);
    if (creditPaise > 0) {
      rawEntries.push({
        date: boulder.date,
        time: boulder.date.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        type: "PURCHASE",
        refId: boulder.id,
        description: `Boulder Purchase (${boulder.vehicleNumber})`,
        debitPaise: 0,
        creditPaise, // We owe supplier
        createdAt: boulder.createdAt,
      });
    }
  }

  for (const collection of collections) {
    const totalPaise = toPaise(collection.totalAmount);
    if (totalPaise <= 0) continue;
    let method = "Cash";
    if (collection.bankPaid > 0) method = "Bank";
    if (collection.gPayPaid > 0) method = "GPay";

    rawEntries.push({
      date: collection.collectionDate,
      time: collection.collectionDate.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
      type: "PAYMENT_RECEIVED",
      refId: collection.id,
      description: collection.remarks || "Payment Received",
      paymentMethod: method,
      debitPaise: 0,
      creditPaise: totalPaise, // Customer paid us (reduces debt or builds advance)
      createdAt: collection.createdAt,
    });
  }

  for (const payment of payments) {
    const totalPaise = toPaise(payment.totalAmount);
    if (totalPaise <= 0) continue;
    let method = "Cash";
    if (payment.bankPaid > 0) method = "Bank";
    if (payment.gPayPaid > 0) method = "GPay";

    rawEntries.push({
      date: payment.paymentDate,
      time: payment.paymentDate.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
      type: "PAYMENT_GIVEN",
      refId: payment.id,
      description: payment.remarks || "Payment Given",
      paymentMethod: method,
      debitPaise: totalPaise, // We paid supplier (reduces liability)
      creditPaise: 0,
      createdAt: payment.createdAt,
    });
  }

  // 4. Sort chronologically
  rawEntries.sort((a, b) => {
    const timeA = a.date.getTime();
    const timeB = b.date.getTime();
    if (timeA !== timeB) return timeA - timeB;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  // 5. Calculate running balance in integer paise and split customer overpayments
  // into PAYMENT_RECEIVED (settling debt -> 0) + CUSTOMER_ADVANCE (R5-02).
  let runningPaise = 0; // Positive = Customer owes us. Negative = Customer Advance / Supplier Payable.

  const ledgerData: Array<{
    partyId: string;
    partyName: string;
    date: Date;
    time: string | null;
    type: string;
    refId: string;
    description: string;
    paymentMethod: string | null;
    debitAmount: number;
    creditAmount: number;
    balance: number;
    createdAt: Date;
  }> = [];

  for (const entry of rawEntries) {
    if (entry.type === "PAYMENT_RECEIVED") {
      if (runningPaise > 0 && entry.creditPaise > runningPaise) {
        const settledPaise = runningPaise;
        const advancePaise = entry.creditPaise - runningPaise;
        runningPaise = 0;
        ledgerData.push({
          partyId: party.id,
          partyName: party.partyName,
          date: entry.date,
          time: entry.time || null,
          type: "PAYMENT_RECEIVED",
          refId: entry.refId,
          description: entry.description,
          paymentMethod: entry.paymentMethod || null,
          debitAmount: 0,
          creditAmount: fromPaise(settledPaise),
          balance: 0,
          createdAt: entry.createdAt,
        });
        runningPaise = -advancePaise;
        ledgerData.push({
          partyId: party.id,
          partyName: party.partyName,
          date: entry.date,
          time: entry.time || null,
          type: "CUSTOMER_ADVANCE",
          refId: entry.refId,
          description: `Customer Advance (${entry.description})`,
          paymentMethod: entry.paymentMethod || null,
          debitAmount: 0,
          creditAmount: fromPaise(advancePaise),
          balance: fromPaise(runningPaise),
          createdAt: entry.createdAt,
        });
        continue;
      }
      if (runningPaise <= 0) {
        runningPaise -= entry.creditPaise;
        ledgerData.push({
          partyId: party.id,
          partyName: party.partyName,
          date: entry.date,
          time: entry.time || null,
          type: "CUSTOMER_ADVANCE",
          refId: entry.refId,
          description: `Customer Advance (${entry.description})`,
          paymentMethod: entry.paymentMethod || null,
          debitAmount: 0,
          creditAmount: fromPaise(entry.creditPaise),
          balance: fromPaise(runningPaise),
          createdAt: entry.createdAt,
        });
        continue;
      }
    }

    runningPaise += entry.debitPaise - entry.creditPaise;
    ledgerData.push({
      partyId: party.id,
      partyName: party.partyName,
      date: entry.date,
      time: entry.time || null,
      type: entry.type,
      refId: entry.refId,
      description: entry.description,
      paymentMethod: entry.paymentMethod || null,
      debitAmount: fromPaise(entry.debitPaise),
      creditAmount: fromPaise(entry.creditPaise),
      balance: fromPaise(runningPaise),
      createdAt: entry.createdAt,
    });
  }

  if (ledgerData.length > 0) {
    await tx.partyLedger.createMany({ data: ledgerData });
  }
}
