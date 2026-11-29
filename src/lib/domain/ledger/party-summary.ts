import type { Prisma } from "@prisma/client";
import { fromPaise } from "@/lib/domain/money";

/**
 * P3.3 / R5-02: Single-CTE party summary query in integer paise.
 * Combines non-voided OutgoingSale credits (falling back to non-voided PartyCredit
 * when a test/legacy record has no OutgoingSale remaining_credit), PartyCollection
 * receipts, IncomingBoulder supplier credits, and PartyPayment disbursements.
 *
 * Enforces R5-02: customer overpayments are surfaced as `customerAdvance >= 0`
 * and NEVER represented as negative `outstanding`.
 */

export type PartySummaryRow = {
  partyName: string;
  totalCredit: number;
  collected: number;
  outstanding: number;
  customerAdvance: number;
  supplierPayable: number;
};

/**
 * Returns per-party credit/collection/outstanding/advance summary in a single query.
 * Accepts either a PrismaClient or TransactionClient for use inside $transaction.
 */
export async function getPartySummary(
  db: Prisma.TransactionClient
): Promise<PartySummaryRow[]> {
  const rows: any[] = await (db as any).$queryRaw`
    WITH sale_credits AS (
      SELECT
        s.party_name AS party_name,
        SUM(
          CASE
            WHEN s.remaining_credit > 0
              THEN CAST(ROUND((s.remaining_credit * 100.0) + 1e-7) AS INTEGER)
            ELSE COALESCE(pc.paise, 0)
          END
        ) AS paise
      FROM outgoing_sales s
      LEFT JOIN (
        SELECT
          sale_id,
          SUM(CAST(ROUND((amount * 100.0) + CASE WHEN amount >= 0 THEN 1e-7 ELSE -1e-7 END) AS INTEGER)) AS paise
        FROM party_credit
        WHERE status != 'voided'
        GROUP BY sale_id
      ) pc ON pc.sale_id = s.id
      WHERE s.voided_at IS NULL
      GROUP BY s.party_name
    ),
    orphan_credits AS (
      SELECT
        pc.party_name AS party_name,
        SUM(CAST(ROUND((pc.amount * 100.0) + CASE WHEN pc.amount >= 0 THEN 1e-7 ELSE -1e-7 END) AS INTEGER)) AS paise
      FROM party_credit pc
      LEFT JOIN outgoing_sales s ON s.id = pc.sale_id
      WHERE s.id IS NULL AND pc.status != 'voided'
      GROUP BY pc.party_name
    ),
    collections AS (
      SELECT
        party_name,
        SUM(CAST(ROUND((total_amount * 100.0) + CASE WHEN total_amount >= 0 THEN 1e-7 ELSE -1e-7 END) AS INTEGER)) AS paise
      FROM party_collections
      GROUP BY party_name
    ),
    boulder_credits AS (
      SELECT
        party_name,
        SUM(CAST(ROUND((remaining_credit * 100.0) + CASE WHEN remaining_credit >= 0 THEN 1e-7 ELSE -1e-7 END) AS INTEGER)) AS paise
      FROM incoming_boulder
      GROUP BY party_name
    ),
    supplier_payments AS (
      SELECT
        party_name,
        SUM(CAST(ROUND((total_amount * 100.0) + CASE WHEN total_amount >= 0 THEN 1e-7 ELSE -1e-7 END) AS INTEGER)) AS paise
      FROM party_payments
      GROUP BY party_name
    ),
    all_names AS (
      SELECT party_name FROM parties
      UNION
      SELECT party_name FROM sale_credits
      UNION
      SELECT party_name FROM orphan_credits
      UNION
      SELECT party_name FROM collections
      UNION
      SELECT party_name FROM boulder_credits
      UNION
      SELECT party_name FROM supplier_payments
    )
    SELECT
      a.party_name AS "partyName",
      COALESCE(sc.paise, 0) + COALESCE(oc.paise, 0) AS "creditPaise",
      COALESCE(col.paise, 0) AS "collectedPaise",
      COALESCE(bc.paise, 0) AS "boulderPaise",
      COALESCE(sp.paise, 0) AS "paidSupplierPaise"
    FROM all_names a
    LEFT JOIN sale_credits sc ON sc.party_name = a.party_name
    LEFT JOIN orphan_credits oc ON oc.party_name = a.party_name
    LEFT JOIN collections col ON col.party_name = a.party_name
    LEFT JOIN boulder_credits bc ON bc.party_name = a.party_name
    LEFT JOIN supplier_payments sp ON sp.party_name = a.party_name
    WHERE a.party_name IS NOT NULL
      AND (
        COALESCE(sc.paise, 0) + COALESCE(oc.paise, 0) != 0
        OR COALESCE(col.paise, 0) != 0
        OR COALESCE(bc.paise, 0) != 0
        OR COALESCE(sp.paise, 0) != 0
      )
    ORDER BY a.party_name ASC
  `;

  return rows.map((r) => {
    const creditPaise = Number(r.creditPaise ?? 0);
    const collectedPaise = Number(r.collectedPaise ?? 0);
    const boulderPaise = Number(r.boulderPaise ?? 0);
    const paidSupplierPaise = Number(r.paidSupplierPaise ?? 0);

    const netPaise = creditPaise + paidSupplierPaise - (collectedPaise + boulderPaise);
    let outstandingPaise = 0;
    let customerAdvancePaise = 0;
    let supplierPayablePaise = 0;

    if (netPaise > 0) {
      outstandingPaise = netPaise;
    } else if (netPaise < 0) {
      if (boulderPaise === 0 && paidSupplierPaise === 0) {
        customerAdvancePaise = -netPaise;
      } else {
        const netSupplierOwed = Math.max(0, boulderPaise - paidSupplierPaise);
        supplierPayablePaise = Math.min(-netPaise, netSupplierOwed);
        customerAdvancePaise = -netPaise - supplierPayablePaise;
      }
    }

    return {
      partyName: String(r.partyName ?? ""),
      totalCredit: fromPaise(creditPaise),
      collected: fromPaise(collectedPaise),
      outstanding: fromPaise(outstandingPaise),
      customerAdvance: fromPaise(customerAdvancePaise),
      supplierPayable: fromPaise(supplierPayablePaise),
    };
  });
}
