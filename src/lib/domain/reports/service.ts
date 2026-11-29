import type { Prisma } from "@prisma/client";
import { getDb } from "@/lib/prisma";
import { toPaise, fromPaise } from "@/lib/domain/money";
import { getPartySummary } from "@/lib/domain/ledger/party-summary";

function dayKey(dateValue: Date | string) {
  const date = typeof dateValue === "string" ? new Date(dateValue) : dateValue;
  return date.toISOString().slice(0, 10);
}

/**
 * Fetches all data required by the Reports module inside a SINGLE
 * Prisma `$transaction` so that all 8 queries share
 * a consistent WAL snapshot. Under connection_limit=1 (P2.3), this prevents
 * the 17.50 vs 122.50 tear that Promise.all caused.
 *
 * CRITICAL: Every query inside the transaction uses `tx` exclusively and
 * NEVER calls getDb() or getPrisma() — doing so with connection_limit=1
 * deadlocks immediately (P1008).
 */
export async function getReportData() {
  const db = await getDb();

  const { sales, boulders, dayBooks, collections, partySummaries, vehicles, parties, dayBookExpenses } =
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const sales = await tx.outgoingSale.findMany({
        where: { voidedAt: null },
        orderBy: { createdAt: "desc" },
        select: {
          saleDate: true,
          bookNumber: true,
          pageNumber: true,
          vehicleNumber: true,
          partyName: true,
          materialName: true,
          qty: true,
          amount: true,
          finalAmount: true,
          cashPaid: true,
          bankPaid: true,
          gPayPaid: true,
          remainingCredit: true,
          tripDelta: true,
        },
      });

      const boulders = await tx.incomingBoulder.findMany({
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { date: true, qty: true, amount: true, cashPaid: true, bankPaid: true, gPayPaid: true, createdAt: true },
      });

      const dayBooks = await tx.dayBook.findMany({
        orderBy: { businessDate: "desc" },
        select: {
          businessDate: true,
          openingCashBalance: true,
          openingBankBalance: true,
          cashSalesTotal: true,
          bankSalesTotal: true,
          gPaySalesTotal: true,
          expenseTotal: true,
          closingCashBalance: true,
          closingBankBalance: true,
        },
      });

      const collections = await tx.partyCollection.findMany({
        orderBy: [{ collectionDate: "desc" }, { createdAt: "desc" }],
        select: { partyName: true, totalAmount: true, cashPaid: true, bankPaid: true, gPayPaid: true, advanceAmount: true, refundAmount: true, collectionDate: true, createdAt: true },
      });

      const partySummaries = await getPartySummary(tx);

      const vehicles = await tx.vehicle.findMany({
        orderBy: { vehicleNumber: "asc" },
        select: { id: true, vehicleNumber: true, tripCount: true },
      });

      const parties = await tx.party.findMany({
        orderBy: { partyName: "asc" },
        select: { id: true, partyName: true },
      });

      const dayBookExpenses = await tx.expense.findMany({
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
        select: { expenseType: true, amount: true, paymentMode: true, expenseDate: true, createdAt: true },
      });

      return { sales, boulders, dayBooks, collections, partySummaries, vehicles, parties, dayBookExpenses };
    }, { maxWait: 10000, timeout: 20000 });

  // --- Integer-paise aggregation on the consistent transaction snapshot ---

  const salesByMaterialPaise = new Map<string, { materialName: string; qty: number; amountPaise: number; finalAmountPaise: number }>();
  const partySalesPaise = new Map<string, { partyName: string; count: number; amountPaise: number }>();
  const vehicleTrips = new Map<string, { vehicleNumber: string; trips: number }>();
  const cashBankGpayPaise = { cash: 0, bank: 0, gpay: 0 };
  const monthlyMaterialPaise = new Map<string, { materialName: string; amountPaise: number; qty: number }>();
  const monthlyPartyOutstanding = new Map<
    string,
    { partyName: string; outstanding: number; customerAdvance: number; totalCredit: number; collected: number }
  >();
  const monthlyVehicleUtilization = new Map<string, { vehicleNumber: string; trips: number }>();
  const monthlyPurchaseSummary = new Map<string, { day: string; qty: number }>();
  const monthlyExpensePaise = new Map<string, { expenseType: string; amountPaise: number; cashPaise: number; bankPaise: number; gPayPaise: number }>();
  const dailyExpensePaise = new Map<string, { expenseType: string; amountPaise: number; cashPaise: number; bankPaise: number; gPayPaise: number }>();
  const dailyPurchases = new Map<string, { qty: number }>();

  for (const sale of sales) {
    const material = salesByMaterialPaise.get(sale.materialName) ?? {
      materialName: sale.materialName,
      qty: 0,
      amountPaise: 0,
      finalAmountPaise: 0,
    };
    material.qty += Number(sale.qty ?? 0);
    material.amountPaise += toPaise(sale.amount);
    material.finalAmountPaise += toPaise(sale.finalAmount);
    salesByMaterialPaise.set(sale.materialName, material);

    const party = partySalesPaise.get(sale.partyName) ?? { partyName: sale.partyName, count: 0, amountPaise: 0 };
    party.count += 1;
    party.amountPaise += toPaise(sale.finalAmount);
    partySalesPaise.set(sale.partyName, party);

    if (sale.vehicleNumber) {
      const currentTrips = vehicleTrips.get(sale.vehicleNumber) ?? { vehicleNumber: sale.vehicleNumber, trips: 0 };
      currentTrips.trips += Number(sale.tripDelta ?? 1);
      vehicleTrips.set(sale.vehicleNumber, currentTrips);
    }

    cashBankGpayPaise.cash += toPaise(sale.cashPaid);
    cashBankGpayPaise.bank += toPaise(sale.bankPaid);
    cashBankGpayPaise.gpay += toPaise(sale.gPayPaid);

    const month = dayKey(sale.saleDate).slice(0, 7);
    const mKey = `${month}:${sale.materialName}`;
    const monthlyMat = monthlyMaterialPaise.get(mKey) ?? {
      materialName: sale.materialName,
      amountPaise: 0,
      qty: 0,
    };
    monthlyMat.amountPaise += toPaise(sale.finalAmount);
    monthlyMat.qty += Number(sale.qty ?? 0);
    monthlyMaterialPaise.set(mKey, monthlyMat);
  }

  const summaryMap = new Map(partySummaries.map((s) => [s.partyName, s]));
  for (const party of parties) {
    const partyName = party.partyName ?? "";
    if (!partyName) continue;
    const summary = summaryMap.get(partyName);
    monthlyPartyOutstanding.set(partyName, {
      partyName,
      outstanding: summary?.outstanding ?? 0,
      customerAdvance: summary?.customerAdvance ?? 0,
      totalCredit: summary?.totalCredit ?? 0,
      collected: summary?.collected ?? 0,
    });
  }
  for (const s of partySummaries) {
    if (!monthlyPartyOutstanding.has(s.partyName)) {
      monthlyPartyOutstanding.set(s.partyName, {
        partyName: s.partyName,
        outstanding: s.outstanding,
        customerAdvance: s.customerAdvance,
        totalCredit: s.totalCredit,
        collected: s.collected,
      });
    }
  }

  for (const vehicle of vehicles) {
    const vehicleNumber = vehicle.vehicleNumber ?? "";
    if (!vehicleNumber) continue;
    monthlyVehicleUtilization.set(vehicleNumber, { vehicleNumber, trips: Number(vehicle.tripCount ?? 0) });
  }

  for (const boulder of boulders) {
    const day = dayKey(boulder.date);
    const current = dailyPurchases.get(day) ?? { qty: 0 };
    current.qty += Number(boulder.qty ?? 0);
    dailyPurchases.set(day, current);
    const month = day.slice(0, 7);
    const monthCurrent = monthlyPurchaseSummary.get(month) ?? { day: month, qty: 0 };
    monthCurrent.qty += Number(boulder.qty ?? 0);
    monthlyPurchaseSummary.set(month, monthCurrent);
  }

  for (const expense of dayBookExpenses) {
    const amtPaise = toPaise(expense.amount);
    const current = dailyExpensePaise.get(expense.expenseType) ?? {
      expenseType: expense.expenseType,
      amountPaise: 0,
      cashPaise: 0,
      bankPaise: 0,
      gPayPaise: 0,
    };
    current.amountPaise += amtPaise;
    if (expense.paymentMode === "CASH") current.cashPaise += amtPaise;
    else if (expense.paymentMode === "BANK") current.bankPaise += amtPaise;
    else if (expense.paymentMode === "GPAY") current.gPayPaise += amtPaise;
    dailyExpensePaise.set(expense.expenseType, current);

    const monthCurrent = monthlyExpensePaise.get(expense.expenseType) ?? {
      expenseType: expense.expenseType,
      amountPaise: 0,
      cashPaise: 0,
      bankPaise: 0,
      gPayPaise: 0,
    };
    monthCurrent.amountPaise += amtPaise;
    if (expense.paymentMode === "CASH") monthCurrent.cashPaise += amtPaise;
    else if (expense.paymentMode === "BANK") monthCurrent.bankPaise += amtPaise;
    else if (expense.paymentMode === "GPAY") monthCurrent.gPayPaise += amtPaise;
    monthlyExpensePaise.set(expense.expenseType, monthCurrent);
  }

  const dayBookSummary = dayBooks.map((dayBook) => ({
    businessDate: dayBook.businessDate,
    openingCashBalance: dayBook.openingCashBalance,
    openingBankBalance: dayBook.openingBankBalance,
    cashSalesTotal: dayBook.cashSalesTotal,
    bankSalesTotal: dayBook.bankSalesTotal,
    gPaySalesTotal: dayBook.gPaySalesTotal,
    expenseTotal: dayBook.expenseTotal,
    closingCashBalance: dayBook.closingCashBalance,
    closingBankBalance: dayBook.closingBankBalance,
  }));

  const partyListNames = Array.from(monthlyPartyOutstanding.keys());

  return {
    daily: {
      salesSummary: sales,
      materialWiseSales: Array.from(salesByMaterialPaise.values()).map((m) => ({
        materialName: m.materialName,
        qty: m.qty,
        amount: fromPaise(m.amountPaise),
        finalAmount: fromPaise(m.finalAmountPaise),
      })),
      vehicleTripReport: Array.from(vehicleTrips.values()),
      partyWiseSales: Array.from(partySalesPaise.values()).map((p) => ({
        partyName: p.partyName,
        count: p.count,
        amount: fromPaise(p.amountPaise),
      })),
      creditSales: sales.filter((sale) => Number(sale.remainingCredit ?? 0) > 0),
      cashBankGpaySummary: {
        cash: fromPaise(cashBankGpayPaise.cash),
        bank: fromPaise(cashBankGpayPaise.bank),
        gpay: fromPaise(cashBankGpayPaise.gpay),
      },
      expensesSummary: Array.from(dailyExpensePaise.values()).map((e) => ({
        expenseType: e.expenseType,
        amount: fromPaise(e.amountPaise),
        cashPaid: fromPaise(e.cashPaise),
        bankPaid: fromPaise(e.bankPaise),
        gPayPaid: fromPaise(e.gPayPaise),
      })),
      purchasesSummary: boulders,
      dayBookSummary,
    },
    monthly: {
      salesByMaterial: Array.from(monthlyMaterialPaise.values()).map((m) => ({
        materialName: m.materialName,
        qty: m.qty,
        amount: fromPaise(m.amountPaise),
      })),
      partyOutstanding: Array.from(monthlyPartyOutstanding.values()),
      collections,
      vehicleUtilization: Array.from(monthlyVehicleUtilization.values()),
      purchaseSummary: Array.from(monthlyPurchaseSummary.values()),
      expenseSummary: Array.from(monthlyExpensePaise.values()).map((e) => ({
        expenseType: e.expenseType,
        amount: fromPaise(e.amountPaise),
        cashPaid: fromPaise(e.cashPaise),
        bankPaid: fromPaise(e.bankPaise),
        gPayPaid: fromPaise(e.gPayPaise),
      })),
    },
    print: {
      saleReceipts: sales,
      dayBookPrint: dayBooks,
      dailyClosingReport: dayBookSummary,
      partyStatements: partyListNames.map((partyName) => {
        const s = monthlyPartyOutstanding.get(partyName);
        return {
          partyName,
          totalCredit: s?.totalCredit ?? 0,
          collected: s?.collected ?? 0,
          outstanding: s?.outstanding ?? 0,
          customerAdvance: s?.customerAdvance ?? 0,
          sales: sales.filter((sale) => sale.partyName === partyName),
          collections: collections.filter((collection) => collection.partyName === partyName),
        };
      }),
    },
  };
}
