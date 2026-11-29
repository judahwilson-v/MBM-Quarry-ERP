"use server";

import { getDb } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
  validateWithSchema,
  CreateWeighbridgeTicketSchema,
  CompleteWeighbridgeTicketSchema,
  VoidWeighbridgeTicketSchema,
} from "@/lib/validators/schemas";
import { sanitizeError } from "@/lib/utils/sanitize-error";
import { requireActor } from "@/app/actions/auth";
import { requireControlActor } from "@/lib/identity/control";
import { writeAuditEvent } from "@/lib/domain";

// ---------------------------------------------------------------------------
// Bounded allocation queue for ticket-number serialization (P3.1)
// ---------------------------------------------------------------------------
// All createWeighbridgeTicket calls funnel through this queue to prevent
// concurrent ticket-number collisions. Hard bounds prevent OOM and starvation.

const MAX_ALLOCATION_QUEUE_DEPTH = 25;
const ALLOCATION_QUEUE_TIMEOUT_MS = 10_000;

type QueueEntry = {
  resolve: () => void;
  reject: (err: Error) => void;
  cleanup: () => void;
};

const allocationQueue: QueueEntry[] = [];
let queueProcessing = false;

async function acquireAllocationSlot(signal?: AbortSignal): Promise<void> {
  if (!queueProcessing) {
    // No contention — take the slot immediately
    queueProcessing = true;
    return;
  }

  if (signal?.aborted) {
    throw new Error("Weighbridge ticket allocation aborted.");
  }

  if (allocationQueue.length >= MAX_ALLOCATION_QUEUE_DEPTH) {
    throw new Error(
      "Weighbridge queue busy — too many concurrent requests. Please retry in a moment."
    );
  }

  const controller = new AbortController();

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      controller.signal.removeEventListener("abort", onAbort);
      signal?.removeEventListener("abort", onExternalAbort);
    };

    const evictAndReject = (message: string) => {
      if (settled) return;
      settled = true;
      const idx = allocationQueue.indexOf(entry);
      if (idx !== -1) allocationQueue.splice(idx, 1);
      cleanup();
      reject(new Error(message));
    };

    const onAbort = () => evictAndReject("Weighbridge ticket allocation timed out. Please retry.");
    const onExternalAbort = () => evictAndReject("Weighbridge ticket allocation aborted.");

    const timer = setTimeout(() => {
      controller.abort();
    }, ALLOCATION_QUEUE_TIMEOUT_MS);

    const entry: QueueEntry = {
      resolve: () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      },
      reject: (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      },
      cleanup,
    };

    controller.signal.addEventListener("abort", onAbort, { once: true });
    signal?.addEventListener("abort", onExternalAbort, { once: true });
    allocationQueue.push(entry);
  });
}

function releaseAllocationSlot(): void {
  const next = allocationQueue.shift();
  if (next) {
    next.resolve();
  } else {
    queueProcessing = false;
  }
}

// ---------------------------------------------------------------------------
// Concurrency classification helpers
// ---------------------------------------------------------------------------

/**
 * Known Prisma error codes associated with concurrency collisions, DB locks, and transaction timeouts.
 */
const RETRIABLE_PRISMA_CODES = new Set(["P2002", "P2010", "P1008", "P2028"]);

/**
 * Classifies whether an error thrown during ticket creation is a retriable concurrency issue.
 */
function isRetriableConcurrencyError(error: any): boolean {
  if (!error) return false;

  if (typeof error.code === "string" && RETRIABLE_PRISMA_CODES.has(error.code)) {
    return true;
  }

  if (typeof error.message === "string") {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("ticket_number") ||
      msg.includes("database is locked") ||
      msg.includes("sqlite_busy") ||
      msg.includes("timed out") ||
      msg.includes("transaction expired") ||
      msg.includes("transaction api error")
    );
  }

  return false;
}

/**
 * Safely invokes Next.js revalidatePath without throwing if executed outside HTTP request context or during test execution.
 */
function safeRevalidatePath(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // Ignore cache invalidation failures outside Next.js request lifecycle
  }
}

// ---------------------------------------------------------------------------
// createWeighbridgeTicket
// ---------------------------------------------------------------------------

/**
 * Creates a new weighbridge ticket.
 * Typically happens when a truck enters the quarry and sits on the weighbridge.
 * Gated by requireActor (P3.1 / R5-07).
 */
export async function createWeighbridgeTicket(
  data: {
    vehicleNumber: string;
    partyId?: string;
    materialId?: string;
    ticketType?: "INCOMING" | "OUTGOING";
    weight: number;
  },
  sessionToken?: string | null
) {
  let actor;
  let validatedData;
  try {
    // Actor gate: require authenticated session once enrollment is complete
    actor = await requireActor(sessionToken);
    validatedData = validateWithSchema(CreateWeighbridgeTicketSchema, data);
  } catch (error: any) {
    return { success: false as const, message: sanitizeError(error) };
  }

  // Acquire bounded allocation slot (serializes ticket-number assignment)
  try {
    await acquireAllocationSlot();
  } catch (error: any) {
    return { success: false, message: error.message };
  }

  const MAX_RETRIES = 5;
  let attempt = 0;

  try {
    while (attempt < MAX_RETRIES) {
      attempt++;
      try {
        const prisma = await getDb();

        const ticket = await prisma.$transaction(async (tx) => {
          // Calculate the next ticket number manually for SQLite atomically
          const maxTicket = await tx.weighbridgeTicket.aggregate({
            _max: { ticketNumber: true }
          });
          const nextTicketNumber = (maxTicket._max.ticketNumber || 0) + 1;

          const created = await tx.weighbridgeTicket.create({
            data: {
              ticketNumber: nextTicketNumber,
              vehicleNumber: validatedData.vehicleNumber,
              partyId: validatedData.partyId ?? undefined,
              materialId: validatedData.materialId ?? undefined,
              ticketType: (validatedData.ticketType as "INCOMING" | "OUTGOING") || "OUTGOING",
              status: "FIRST_WEIGHT",
              // If it's an OUTGOING sale, the first weight is the TARE (empty truck).
              // If it's an INCOMING boulder purchase, the first weight is the GROSS (loaded truck).
              ...(validatedData.ticketType === "INCOMING"
                  ? { grossWeight: validatedData.weight, grossTime: new Date() }
                  : { tareWeight: validatedData.weight, tareTime: new Date() })
            }
          });

          // Audit: record ticket creation (P3.1 / 9bu F-4)
          await writeAuditEvent(tx, {
            entityName: "WeighbridgeTicket",
            entityId: created.id,
            action: "create",
            role: actor?.name ?? "system",
            after: {
              ticketNumber: created.ticketNumber,
              vehicleNumber: created.vehicleNumber,
              ticketType: created.ticketType,
              status: created.status,
            },
          });

          return created;
        }, { maxWait: 15000, timeout: 20000 });

        safeRevalidatePath("/weighbridge");
        return { success: true, ticket };
      } catch (error: any) {
        const isRetriable = isRetriableConcurrencyError(error);

        if (isRetriable && attempt < MAX_RETRIES) {
          const delay = 50 * attempt + Math.floor(Math.random() * 25);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        if (!isRetriable) {
          console.error("Non-retriable error creating weighbridge ticket:", error);
          return {
            success: false,
            message: sanitizeError(error, "Failed to create weighbridge ticket due to a system error. Please try again.")
          };
        }

        console.error(`Weighbridge ticket allocation failed after ${attempt} retry attempts:`, error);
        break;
      }
    }

    return {
      success: false,
      message: "Unable to allocate ticket number due to high concurrency. Please retry."
    };
  } finally {
    // Always release the queue slot, even on error
    releaseAllocationSlot();
  }
}

// ---------------------------------------------------------------------------
// completeWeighbridgeTicket
// ---------------------------------------------------------------------------

/**
 * Completes a weighbridge ticket when the truck returns to the weighbridge.
 * Uses atomic updateMany with status guard to prevent double-completion (P3.1).
 * Rejects net weight <= 0 instead of silently clamping (P3.1).
 */
export async function completeWeighbridgeTicket(
  ticketId: string,
  finalWeight: number,
  sessionToken?: string | null
) {
  let actor;
  let validatedData;
  try {
    // Actor gate: require authenticated session once enrollment is complete
    actor = await requireActor(sessionToken);
    validatedData = validateWithSchema(CompleteWeighbridgeTicketSchema, { ticketId, finalWeight });
  } catch (error: any) {
    return { success: false as const, message: sanitizeError(error) };
  }

  try {
    const prisma = await getDb();

    const result = await prisma.$transaction(async (tx) => {
      // Read the ticket inside the transaction for consistency
      const ticket = await tx.weighbridgeTicket.findUnique({
        where: { id: validatedData.ticketId }
      });

      if (!ticket) return { success: false as const, message: "Ticket not found." };

      // Compute net weight and reject if non-positive (P3.1: no Math.max(0, ...))
      let updateData: any = { status: "SECOND_WEIGHT" };
      let netWeight: number;

      if (ticket.ticketType === "INCOMING") {
        // Incoming: first weight was gross, now we have tare (empty truck)
        const tareWeight = validatedData.finalWeight;
        netWeight = (ticket.grossWeight || 0) - tareWeight;
        if (netWeight <= 0) {
          return {
            success: false as const,
            message: "Net weight is zero or negative (tare >= gross). Please verify weights."
          };
        }
        updateData = {
          ...updateData,
          tareWeight,
          tareTime: new Date(),
          netWeight,
        };
      } else {
        // Outgoing: first weight was tare, now we have gross (loaded truck)
        const grossWeight = validatedData.finalWeight;
        netWeight = grossWeight - (ticket.tareWeight || 0);
        if (netWeight <= 0) {
          return {
            success: false as const,
            message: "Net weight is zero or negative (gross <= tare). Please verify weights."
          };
        }
        updateData = {
          ...updateData,
          grossWeight,
          grossTime: new Date(),
          netWeight,
        };
      }

      // Atomic status guard: only update if status is still FIRST_WEIGHT (P3.1)
      const { count } = await tx.weighbridgeTicket.updateMany({
        where: { id: validatedData.ticketId, status: "FIRST_WEIGHT" },
        data: updateData,
      });

      if (count === 0) {
        return {
          success: false as const,
          message: "Ticket is already completed or voided."
        };
      }

      // Audit: record ticket completion (P3.1 / 9bu F-4)
      await writeAuditEvent(tx, {
        entityName: "WeighbridgeTicket",
        entityId: validatedData.ticketId,
        action: "update",
        role: actor?.name ?? "system",
        before: { status: "FIRST_WEIGHT" },
        after: {
          status: "SECOND_WEIGHT",
          netWeight,
          ticketType: ticket.ticketType,
        },
      });

      // Fetch the updated ticket for the response
      const updatedTicket = await tx.weighbridgeTicket.findUnique({
        where: { id: validatedData.ticketId }
      });

      return { success: true as const, ticket: updatedTicket! };
    }, { maxWait: 15000, timeout: 20000 });

    if (result.success) {
      safeRevalidatePath("/weighbridge");
    }
    return result;
  } catch (error: any) {
    console.error("Error completing weighbridge ticket:", error);
    return {
      success: false as const,
      message: sanitizeError(error, "Failed to complete weighbridge ticket due to a system error. Please try again.")
    };
  }
}

// ---------------------------------------------------------------------------
// getPendingTickets
// ---------------------------------------------------------------------------

/**
 * Fetches all pending tickets (vehicles currently inside the quarry).
 */
export async function getPendingTickets() {
  try {
    const prisma = await getDb();
    const tickets = await prisma.weighbridgeTicket.findMany({
      where: { status: "FIRST_WEIGHT" },
      orderBy: { createdAt: 'desc' }
    });
    return { success: true, tickets };
  } catch (error: any) {
    console.error("Error fetching pending tickets:", error);
    return {
      success: false,
      message: "Failed to fetch pending tickets due to a system error. Please try again.",
      tickets: []
    };
  }
}

// ---------------------------------------------------------------------------
// voidWeighbridgeTicket
// ---------------------------------------------------------------------------

/**
 * Voids a ticket in case of an error.
 * Requires owner/privileged actor per R5-07 (voiding is a sensitive operation).
 * Uses atomic updateMany with status guard to prevent double-void (P3.1).
 */
export async function voidWeighbridgeTicket(
  ticketId: string,
  remarks: string,
  sessionToken?: string | null
) {
  let actor;
  let validatedData;
  try {
    // Control actor gate: voiding requires owner approval per R5-07 once enrolled
    actor = await requireControlActor(sessionToken);
    validatedData = validateWithSchema(VoidWeighbridgeTicketSchema, { ticketId, remarks });
  } catch (error: any) {
    return { success: false as const, message: sanitizeError(error) };
  }

  try {
    const prisma = await getDb();

    const result = await prisma.$transaction(async (tx) => {
      // Atomic status guard: only void if status is still FIRST_WEIGHT (P3.1)
      const { count } = await tx.weighbridgeTicket.updateMany({
        where: { id: validatedData.ticketId, status: "FIRST_WEIGHT" },
        data: { status: "VOID", remarks: validatedData.remarks },
      });

      if (count === 0) {
        // Check if ticket exists at all to give a better error message
        const existing = await tx.weighbridgeTicket.findUnique({
          where: { id: validatedData.ticketId }
        });
        if (!existing) {
          return { success: false as const, message: "Ticket not found." };
        }
        return {
          success: false as const,
          message: "Ticket is already completed or voided."
        };
      }

      const updatedTicket = await tx.weighbridgeTicket.findUnique({
        where: { id: validatedData.ticketId },
      });

      // Audit with action="update" so sync upserts status="VOID" remotely
      // instead of deleting the cloud record (P3.1 / 9bu F-4).
      await writeAuditEvent(tx, {
        entityName: "WeighbridgeTicket",
        entityId: validatedData.ticketId,
        action: "update",
        role: actor?.name ?? "system",
        before: { status: "FIRST_WEIGHT" },
        after: updatedTicket ?? { status: "VOID", remarks: validatedData.remarks },
      });

      return { success: true as const };
    }, { maxWait: 15000, timeout: 20000 });

    if (result.success) {
      safeRevalidatePath("/weighbridge");
    }
    return result;
  } catch (error: any) {
    console.error("Error voiding weighbridge ticket:", error);

    if (error?.code === "P2025") {
      return { success: false, message: "Ticket not found." };
    }

    return {
      success: false,
      message: sanitizeError(error, "Failed to void weighbridge ticket due to a system error. Please try again.")
    };
  }
}
