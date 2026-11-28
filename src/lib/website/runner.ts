import type { PrismaClient } from '@prisma/client';
import { getDb } from '@/lib/prisma';
import { createSyncClient } from '@/lib/supabase/client-sync';
import { withSyncLease } from '@/lib/sync/sync-lease';
import { verifyQuarrySiteLock } from '@/lib/sync/sync-service';
import type { DecisionReceipt } from './decision-bridge';
import { websiteApprovalRoundTrip } from './round-trip';
import { websiteProviderTransport } from './provider-adapter';

export const MBM_SUPABASE_PROJECT_REF = 'slgkzhchczgvfhryejqu';

export function isWebsiteBridgeEnabled(): boolean {
  return process.env.MBM_WEBSITE_BRIDGE_ENABLED !== 'false';
}

// Explicit, server-internal launch point. Accepts only a pre-authenticated
// restricted sync client after site-lock verification.
export async function runConfiguredWebsiteBridge(config: {
  enabled: boolean;
  verifiedProjectId?: string;
  db: PrismaClient;
  approvedServiceClient?: unknown;
}) {
  if (!config.enabled) return { state: 'DISABLED' as const, receipts: [] as DecisionReceipt[] };
  if (!config.verifiedProjectId || !config.approvedServiceClient) throw new Error('Website bridge provider setup is incomplete.');
  return { state: 'CHECKED' as const, receipts: await websiteApprovalRoundTrip(config.db, websiteProviderTransport(config.approvedServiceClient)) };
}

/**
 * Sync-lifecycle entrypoint (P6.1): enforces MBM_WEBSITE_BRIDGE_ENABLED feature flag,
 * acquires the process sync lease, verifies single-quarry site lock (R5-09),
 * mirrors local ChangeRequests to website_change_requests, and processes
 * claimed website_decision_intents cleanly.
 */
export async function syncWebsiteApprovals(deps?: {
  db?: PrismaClient;
  supabase?: unknown;
}) {
  if (!isWebsiteBridgeEnabled()) {
    return { state: 'DISABLED' as const, receipts: [] as DecisionReceipt[] };
  }
  return withSyncLease('website_bridge', async () => {
    const db = deps?.db ?? await getDb();
    const supabase = (deps?.supabase ?? await createSyncClient()) as Awaited<ReturnType<typeof createSyncClient>>;
    await verifyQuarrySiteLock(db, supabase);
    return runConfiguredWebsiteBridge({
      enabled: true,
      verifiedProjectId: MBM_SUPABASE_PROJECT_REF,
      db,
      approvedServiceClient: supabase,
    });
  });
}
