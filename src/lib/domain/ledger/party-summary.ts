import type { Prisma } from "@prisma/client";

/**
 * P3.3: Single-CTE party summary query.
 * Replaces the N+1 loop in listPartyCollectionSummary with a single efficient
 * SQL query that computes totalCredit, collected, and outstanding per party.
 *
 * Uses the PartyLedger's latest balance per party (ROW_NUMBER window function)
 * combined with aggregated PartyCredit totals and PartyCollection totals.
 *
 * Can be used inside a $transaction by passing the transaction client as `db`.
 */

export type PartySummaryRow = {
  partyName: string;
  totalCredit: number;
  collected: number;
  outstanding: number;
};

/**
 * Returns per-party credit/collection/outstanding summary in a single query.
 * Accepts either a PrismaClient or TransactionClient for use inside $transaction.
 */
export async function getPartySummary(
  db: Prisma.TransactionClient
): Promise<PartySummaryRow[]> {
  const rows: any[] = await (db as any).$queryRaw`
    SELECT
      p.party_name AS "partyName",
      COALESCE(credit.total_credit, 0) AS "totalCredit",
      COALESCE(coll.total_collected, 0) AS "collected",
      COALESCE(ledger.balance, 0) AS "outstanding"
    FROM parties p
    LEFT JOIN (
      SELECT party_name, SUM(amount) AS total_credit
      FROM party_credit
      GROUP BY party_name
    ) credit ON credit.party_name = p.party_name
    LEFT JOIN (
      SELECT party_name, SUM(total_amount) AS total_collected
      FROM party_collections
      GROUP BY party_name
    ) coll ON coll.party_name = p.party_name
    LEFT JOIN (
      SELECT party_id, balance
      FROM (
        SELECT party_id, balance,
               ROW_NUMBER() OVER (PARTITION BY party_id ORDER BY date DESC, created_at DESC) AS rn
        FROM party_ledger
        WHERE party_id IS NOT NULL
      )
      WHERE rn = 1
    ) ledger ON ledger.party_id = p.id
    WHERE COALESCE(credit.total_credit, 0) != 0
       OR COALESCE(coll.total_collected, 0) != 0
       OR COALESCE(ledger.balance, 0) != 0
    ORDER BY p.party_name ASC
  `;

  return rows.map((r) => ({
    partyName: String(r.partyName ?? ""),
    totalCredit: Number(r.totalCredit ?? 0),
    collected: Number(r.collected ?? 0),
    outstanding: Number(r.outstanding ?? 0),
  }));
}
