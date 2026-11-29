"use server";

import { pushSync } from "./sync-service";
import { deliverPendingOutbox } from "./outbox";
import { checkOnlineStatus } from "./connectivity";
import { syncWebsiteApprovals } from "@/lib/website/runner";

/**
 * Fire-and-forget sync push.  Call this after every local save/delete
 * so data reaches Supabase immediately when the network is available.
 *
 * If the network is down, this silently does nothing — data stays safe
 * in local SQLite and will sync the next time the user is online.
 */
export async function triggerAutoSync(): Promise<void> {
  try {
    const online = await checkOnlineStatus();
    if (!online) return; // offline — skip silently

    await deliverPendingOutbox().catch((err) =>
      console.warn("[Auto-Sync] Outbox delivery notice:", err?.message || err)
    );
    await pushSync();
    await syncWebsiteApprovals().catch((err) =>
      console.warn("[Auto-Sync] Website approval bridge notice:", err?.message || err)
    );
  } catch (error) {
    // Never throw from auto-sync — it must not break the caller's save flow
    console.error("[Auto-Sync] Background push failed (will retry later):", error);
  }
}
