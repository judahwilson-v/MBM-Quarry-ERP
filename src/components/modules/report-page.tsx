"use client";

import { useMemo, useState } from "react";
import { Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { handlePrint } from "@/lib/utils/print";

type ReportData = Awaited<ReturnType<typeof import("@/lib/domain/reports/service").getReportData>>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="print-card">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Reusable table component for print-view structured data
// ---------------------------------------------------------------------------
function DataTable({
  headers,
  rows,
  emptyMessage = "No data available.",
}: {
  headers: string[];
  rows: (string | number)[][];
  emptyMessage?: string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground italic">{emptyMessage}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b bg-muted/40">
            {headers.map((h, i) => (
              <th key={i} className="text-left px-2 py-1.5 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-b last:border-b-0">
              {row.map((cell, ci) => (
                <td key={ci} className="px-2 py-1 whitespace-nowrap">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportPage({ data }: { data: ReportData }) {
  const [mode, setMode] = useState<"daily" | "monthly" | "print">("daily");

  function exportToExcel() {
    const wb = XLSX.utils.book_new();

    const addSheet = (dataList: any[], name: string) => {
      if (!dataList || dataList.length === 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Message: "No data" }]), name);
      } else {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dataList), name);
      }
    };

    // Daily sheets
    addSheet(data.daily.salesSummary, "Sales Summary");
    addSheet(data.daily.materialWiseSales, "Material Sales");
    addSheet(data.daily.vehicleTripReport, "Vehicle Trips");
    addSheet(data.daily.partyWiseSales, "Party Sales");
    addSheet(data.daily.creditSales, "Credit Sales");
    addSheet(data.daily.expensesSummary, "Expenses");
    addSheet(data.daily.purchasesSummary, "Purchases");
    addSheet(data.daily.dayBookSummary, "Day Book");
    
    // Monthly sheets
    addSheet(data.monthly.salesByMaterial, "Monthly Material Sales");
    addSheet(data.monthly.partyOutstanding, "Party Outstanding");
    addSheet(data.monthly.collections, "Collections");
    addSheet(data.monthly.vehicleUtilization, "Vehicle Utilization");
    addSheet(data.monthly.purchaseSummary, "Monthly Purchases");
    addSheet(data.monthly.expenseSummary, "Monthly Expenses");

    XLSX.writeFile(wb, `MBM_Quarry_Report_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
  }

  // -------------------------------------------------------------------------
  // Print-view structured data builders
  // -------------------------------------------------------------------------

  const salesTableRows = useMemo(
    () =>
      data.daily.salesSummary.map((s) => [
        formatDate(s.saleDate),
        s.bookNumber != null ? `${s.bookNumber}/${s.pageNumber ?? ""}` : "-",
        s.partyName || "Cash",
        s.vehicleNumber,
        s.materialName,
        `${Number(s.qty ?? 0).toFixed(2)} CFT`,
        formatCurrency(s.finalAmount),
        formatCurrency(Number(s.cashPaid ?? 0) + Number(s.bankPaid ?? 0) + Number(s.gPayPaid ?? 0)),
        formatCurrency(s.remainingCredit),
      ]),
    [data.daily.salesSummary]
  );

  const expenseTableRows = useMemo(
    () =>
      data.daily.expensesSummary.map((e) => [
        e.expenseType,
        formatCurrency(e.amount),
        formatCurrency(e.cashPaid),
        formatCurrency(e.bankPaid),
        formatCurrency(e.gPayPaid),
      ]),
    [data.daily.expensesSummary]
  );

  const purchaseTableRows = useMemo(
    () =>
      data.daily.purchasesSummary.map((p) => [
        formatDate(p.date),
        `${Number(p.qty ?? 0).toFixed(2)} CFT`,
        formatCurrency(p.amount),
        formatCurrency(p.cashPaid),
        formatCurrency(p.bankPaid),
        formatCurrency(p.gPayPaid),
      ]),
    [data.daily.purchasesSummary]
  );

  const dayBookRows = useMemo(
    () =>
      data.daily.dayBookSummary.map((d) => [
        formatDate(d.businessDate),
        formatCurrency(d.openingCashBalance),
        formatCurrency(d.openingBankBalance),
        formatCurrency(d.cashSalesTotal),
        formatCurrency(d.bankSalesTotal),
        formatCurrency(d.gPaySalesTotal),
        formatCurrency(d.expenseTotal),
        formatCurrency(d.closingCashBalance),
        formatCurrency(d.closingBankBalance),
      ]),
    [data.daily.dayBookSummary]
  );

  const partyOutstandingRows = useMemo(
    () =>
      data.print.partyStatements.map((p) => [
        p.partyName,
        formatCurrency(
          p.totalCredit ?? p.sales.reduce((sum, s) => sum + Number(s.remainingCredit ?? 0), 0)
        ),
        formatCurrency(
          p.collected ?? p.collections.reduce((sum, c) => sum + Number(c.totalAmount ?? 0), 0)
        ),
        formatCurrency(p.outstanding),
        formatCurrency(p.customerAdvance ?? 0),
      ]),
    [data.print.partyStatements]
  );

  return (
    <div className={cn("space-y-5 p-4 lg:p-6", mode === "print" && "a4-print")}>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Reports</h1>
          <p className="text-sm text-muted-foreground">Daily, monthly, and print-ready quarry summaries.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setMode("daily")}>Daily</Button>
          <Button variant="outline" onClick={() => setMode("monthly")}>Monthly</Button>
          <Button variant="outline" onClick={() => setMode("print")}>Print View</Button>
          <Button variant="outline" onClick={exportToExcel} className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200">
            <Download className="mr-2 h-4 w-4" />
            Export Excel
          </Button>
          <Button onClick={() => handlePrint()}>
            <Printer className="mr-2 h-4 w-4" />
            Print/PDF
          </Button>
        </div>
      </div>

      {mode !== "print" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Section title="Daily Reports">
            <div className="space-y-2 text-sm">
              <p>Sales Summary: {data.daily.salesSummary.length}</p>
              <p>Material-wise Sales: {data.daily.materialWiseSales.length}</p>
              <p>Vehicle Trip Report: {data.daily.vehicleTripReport.length}</p>
              <p>Party-wise Sales: {data.daily.partyWiseSales.length}</p>
              <p>Credit Sales: {data.daily.creditSales.length}</p>
              <p>Cash / Bank / GPay Summary: {formatCurrency(data.daily.cashBankGpaySummary.cash)} / {formatCurrency(data.daily.cashBankGpaySummary.bank)} / {formatCurrency(data.daily.cashBankGpaySummary.gpay)}</p>
              <p>Expenses Summary: {data.daily.expensesSummary.length}</p>
              <p>Purchases Summary: {data.daily.purchasesSummary.length}</p>
              <p>Day Book Summary: {data.daily.dayBookSummary.length}</p>
            </div>
          </Section>
          <Section title="Monthly Reports">
            <div className="space-y-2 text-sm">
              <p>Sales by Material: {data.monthly.salesByMaterial.length}</p>
              <p>Party Outstanding: {data.monthly.partyOutstanding.length}</p>
              <p>Collections: {data.monthly.collections.length}</p>
              <p>Vehicle Utilization: {data.monthly.vehicleUtilization.length}</p>
              <p>Purchase Summary: {data.monthly.purchaseSummary.length}</p>
              <p>Expense Summary: {data.monthly.expenseSummary.length}</p>
            </div>
          </Section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Daily Closing Report */}
          <Section title="Daily Closing Report — Sales Summary">
            <DataTable
              headers={["Date", "Book/Page", "Party", "Vehicle", "Material", "Qty", "Amount", "Paid", "Credit"]}
              rows={salesTableRows}
            />
            <div className="mt-3 pt-3 border-t text-xs space-y-1">
              <p><strong>Cash:</strong> {formatCurrency(data.daily.cashBankGpaySummary.cash)} | <strong>Bank:</strong> {formatCurrency(data.daily.cashBankGpaySummary.bank)} | <strong>GPay:</strong> {formatCurrency(data.daily.cashBankGpaySummary.gpay)}</p>
            </div>
          </Section>

          <Section title="Expenses Summary">
            <DataTable
              headers={["Expense Type", "Amount", "Cash", "Bank", "GPay"]}
              rows={expenseTableRows}
            />
          </Section>

          <Section title="Boulder Purchases Summary">
            <DataTable
              headers={["Date", "Qty", "Amount", "Cash", "Bank", "GPay"]}
              rows={purchaseTableRows}
            />
          </Section>

          <Section title="Day Book — Opening / Closing Reconciliation">
            <DataTable
              headers={["Date", "Open Cash", "Open Bank", "Cash Sales", "Bank Sales", "GPay Sales", "Expenses", "Close Cash", "Close Bank"]}
              rows={dayBookRows}
            />
          </Section>

          {/* Party Statement / Outstanding Summary */}
          <Section title="Party Statement — Outstanding Summary">
            <DataTable
              headers={["Party Name", "Total Credit (₹)", "Total Collected (₹)", "Outstanding (₹)", "Customer Advance (₹)"]}
              rows={partyOutstandingRows}
              emptyMessage="No party credit data."
            />
          </Section>

          <Section title="Vehicle Utilization">
            <DataTable
              headers={["Vehicle Number", "Trips"]}
              rows={data.monthly.vehicleUtilization.map((v) => [v.vehicleNumber, v.trips])}
              emptyMessage="No vehicle data."
            />
          </Section>

          <Section title="Monthly Sales by Material">
            <DataTable
              headers={["Material", "Qty (CFT)", "Amount (₹)"]}
              rows={data.monthly.salesByMaterial.map((m) => [
                m.materialName,
                `${Number(m.qty ?? 0).toFixed(2)}`,
                formatCurrency(m.amount),
              ])}
              emptyMessage="No material sales data."
            />
          </Section>
        </div>
      )}
    </div>
  );
}
