import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({
  db: null as any,
  txGate: null as null | Promise<void>,
  onTxEnter: null as null | (() => void),
  onMetaQueryDone: null as null | (() => void),
}));

vi.mock("@/lib/prisma", () => ({
  getDb: async () => {
    if ((!state.txGate && !state.onTxEnter && !state.onMetaQueryDone) || !state.db) {
      return state.db;
    }
    const baseDb = state.db;
    return new Proxy(baseDb, {
      get(target, prop, receiver) {
        if (prop === "$transaction") {
          return async (...args: any[]) => {
            state.onTxEnter?.();
            if (state.txGate) await state.txGate;
            return target.$transaction(...args);
          };
        }
        if (prop === "appMeta" && state.onMetaQueryDone) {
          const meta = Reflect.get(target, prop, receiver);
          return new Proxy(meta, {
            get(mTarget, mProp, mReceiver) {
              if (mProp === "findUnique") {
                return async (...args: any[]) => {
                  const res = await mTarget.findUnique(...args);
                  state.onMetaQueryDone?.();
                  return res;
                };
              }
              return Reflect.get(mTarget, mProp, mReceiver);
            },
          });
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  },
}));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  createWeighbridgeTicket,
  completeWeighbridgeTicket,
  voidWeighbridgeTicket,
} from "@/app/actions/weighbridge";
import { login } from "@/app/actions/auth";
import { initializeDatabase } from "@/lib/bootstrap";
import {
  CONTROL_PRINCIPAL_KEY,
  ENROLLMENT_KEY,
  hashPin,
} from "@/lib/identity/service";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;

async function configureIsolatedPragmas(db: PrismaClient): Promise<PrismaClient> {
  await db.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
  await db.$executeRawUnsafe("PRAGMA synchronous = NORMAL;");
  await db.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
  await db.$executeRawUnsafe("PRAGMA foreign_keys = ON;");
  return db;
}

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `wb-guards-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return configureIsolatedPragmas(new PrismaClient({ datasources: { db: { url: `file:${file}?connection_limit=1` } } }));
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-wb-guards-"));
  const file = path.join(tempRoot, "test.db");
  const db = await configureIsolatedPragmas(new PrismaClient({ datasources: { db: { url: `file:${file}?connection_limit=1` } } }));
  state.db = db;
  await initializeDatabase(db);
  return db;
}

async function enrollIdentity() {
  const ownerHash = hashPin("9911");
  const workerHash = hashPin("2233");

  const owner = await state.db.appUser.create({
    data: {
      name: "JUDAH",
      role: "owner",
      pinHash: ownerHash.hash,
      pinSalt: ownerHash.salt,
      active: true,
    },
  });
  await state.db.appUser.create({
    data: {
      name: "EMP1",
      role: "worker",
      pinHash: workerHash.hash,
      pinSalt: workerHash.salt,
      active: true,
    },
  });
  await state.db.appMeta.upsert({
    where: { key: ENROLLMENT_KEY },
    update: { value: "true" },
    create: { key: ENROLLMENT_KEY, value: "true" },
  });
  await state.db.appMeta.upsert({
    where: { key: CONTROL_PRINCIPAL_KEY },
    update: { value: owner.id },
    create: { key: CONTROL_PRINCIPAL_KEY, value: owner.id },
  });

  const ownerLogin = await login("JUDAH", "9911");
  const workerLogin = await login("EMP1", "2233");
  if (!ownerLogin.success || !workerLogin.success) {
    throw new Error("Failed to authenticate seeded users for weighbridge test.");
  }
  return {
    ownerToken: ownerLogin.token,
    workerToken: workerLogin.token,
  };
}

describe("P3.1 Weighbridge guards & concurrency", () => {
  beforeEach(async () => {
    prevMbmTestRoot = process.env.MBM_TEST_ROOT;
    state.txGate = null;
    state.onTxEnter = null;
    state.onMetaQueryDone = null;
    state.db = await createIsolatedDb();
    if (!process.env.MBM_TEST_ROOT && tempRoot) {
      process.env.MBM_TEST_ROOT = tempRoot;
    }
  });

  afterEach(async () => {
    vi.clearAllTimers();
    vi.useRealTimers();
    state.txGate = null;
    state.onTxEnter = null;
    state.onMetaQueryDone = null;
    if (prevMbmTestRoot === undefined) {
      delete process.env.MBM_TEST_ROOT;
    } else {
      process.env.MBM_TEST_ROOT = prevMbmTestRoot;
    }
    if (state.db) {
      await state.db.$disconnect();
      state.db = null;
    }
    if (tempRoot) {
      try {
        rmSync(tempRoot, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows SQLite file handle delay in temp cleanup
      }
      tempRoot = null;
    }
  });

  it("rejects negative or zero weights without writing tickets or audits", async () => {
    const resZero = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-AB-1234",
      ticketType: "OUTGOING",
      weight: 0,
    });
    const resNeg = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-AB-1234",
      ticketType: "INCOMING",
      weight: -5,
    });

    expect(resZero.success).toBe(false);
    expect(resNeg.success).toBe(false);
    expect(await state.db.weighbridgeTicket.count()).toBe(0);
    expect(await state.db.auditLog.count()).toBe(0);
  });

  it("rejects tare >= gross on INCOMING and gross <= tare on OUTGOING without leaving SECOND_WEIGHT", async () => {
    const incoming = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-IN-1001",
      ticketType: "INCOMING",
      weight: 20,
    });
    expect(incoming.success).toBe(true);

    const badIncomingEq = await completeWeighbridgeTicket(incoming.ticket!.id, 20);
    const badIncomingHigh = await completeWeighbridgeTicket(incoming.ticket!.id, 22);
    expect(badIncomingEq.success).toBe(false);
    expect(badIncomingHigh.success).toBe(false);

    const outgoing = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-OUT-1002",
      ticketType: "OUTGOING",
      weight: 10,
    });
    expect(outgoing.success).toBe(true);

    const badOutgoingEq = await completeWeighbridgeTicket(outgoing.ticket!.id, 10);
    const badOutgoingLow = await completeWeighbridgeTicket(outgoing.ticket!.id, 8);
    expect(badOutgoingEq.success).toBe(false);
    expect(badOutgoingLow.success).toBe(false);

    const stillFirstIn = await state.db.weighbridgeTicket.findUnique({
      where: { id: incoming.ticket!.id },
    });
    const stillFirstOut = await state.db.weighbridgeTicket.findUnique({
      where: { id: outgoing.ticket!.id },
    });
    expect(stillFirstIn?.status).toBe("FIRST_WEIGHT");
    expect(stillFirstOut?.status).toBe("FIRST_WEIGHT");
  });

  it("enforces atomic completion under Promise.all race and records create/complete audits", async () => {
    const created = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-RC-5555",
      ticketType: "OUTGOING",
      weight: 10,
    });
    expect(created.success).toBe(true);

    const results = await Promise.all(
      Array.from({ length: 6 }, () => completeWeighbridgeTicket(created.ticket!.id, 24.5))
    );

    const wins = results.filter((r) => r.success);
    const losses = results.filter((r) => !r.success);
    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(5);
    expect(wins[0].ticket?.netWeight).toBeCloseTo(14.5, 6);

    const audits = await state.db.auditLog.findMany({
      where: { entityName: "WeighbridgeTicket", entityId: created.ticket!.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits).toHaveLength(2);
    expect(audits[0].action).toBe("create");
    expect(audits[1].action).toBe("update");
  });

  it("enforces post-enrollment auth and restricts voidWeighbridgeTicket to control owner", async () => {
    const { ownerToken, workerToken } = await enrollIdentity();

    // Unauthenticated mutations refused cleanly without throwing
    const unauthCreate = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-AUTH-01",
      ticketType: "OUTGOING",
      weight: 11,
    });
    expect(unauthCreate.success).toBe(false);

    // Worker can create and complete tickets
    const created = await createWeighbridgeTicket(
      {
        vehicleNumber: "KL-09-AUTH-01",
        ticketType: "OUTGOING",
        weight: 11,
      },
      workerToken
    );
    expect(created.success).toBe(true);

    // Unauthenticated complete refused
    const unauthComplete = await completeWeighbridgeTicket(created.ticket!.id, 25);
    expect(unauthComplete.success).toBe(false);

    // Worker cannot void ticket per R5-07
    const workerVoid = await voidWeighbridgeTicket(
      created.ticket!.id,
      "Worker void attempt",
      workerToken
    );
    expect(workerVoid.success).toBe(false);

    // Unauthenticated void refused
    const unauthVoid = await voidWeighbridgeTicket(
      created.ticket!.id,
      "No token void attempt"
    );
    expect(unauthVoid.success).toBe(false);

    // Owner (control principal) can void ticket, audited as update with VOID status
    const ownerVoid = await voidWeighbridgeTicket(
      created.ticket!.id,
      "Duplicate entry",
      ownerToken
    );
    expect(ownerVoid.success).toBe(true);

    const row = await state.db.weighbridgeTicket.findUnique({
      where: { id: created.ticket!.id },
    });
    expect(row?.status).toBe("VOID");

    const audits = await state.db.auditLog.findMany({
      where: { entityName: "WeighbridgeTicket", entityId: created.ticket!.id },
      orderBy: { createdAt: "asc" },
    });
    expect(audits).toHaveLength(2);
    expect(audits[1].action).toBe("update");
    expect(JSON.parse(audits[1].payload!).role).toBe("JUDAH");
  });

  it("evicts queued requests on timeout and refuses queue overflow past depth 25", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    let enteredTx!: () => void;
    const txStarted = new Promise<void>((resolve) => {
      enteredTx = resolve;
    });
    let releaseHolder!: () => void;
    state.txGate = new Promise<void>((resolve) => {
      releaseHolder = resolve;
    });
    state.onTxEnter = () => {
      enteredTx();
      state.onTxEnter = null;
    };

    const holderPromise = createWeighbridgeTicket({
      vehicleNumber: "KL-09-Q-00",
      ticketType: "OUTGOING",
      weight: 10,
    });
    await txStarted;

    // Queue 25 waiting requests (fills MAX_ALLOCATION_QUEUE_DEPTH = 25)
    let authChecks = 0;
    let allQueuedAuthDone!: () => void;
    const authDonePromise = new Promise<void>((resolve) => {
      allQueuedAuthDone = resolve;
    });
    state.onMetaQueryDone = () => {
      authChecks++;
      if (authChecks === 25) {
        state.onMetaQueryDone = null;
        allQueuedAuthDone();
      }
    };

    const queuedPromises = Array.from({ length: 25 }, (_, idx) =>
      createWeighbridgeTicket({
        vehicleNumber: `KL-09-Q-${String(idx + 1).padStart(2, "0")}`,
        ticketType: "OUTGOING",
        weight: 10,
      })
    );
    await authDonePromise;
    await new Promise<void>((r) => setImmediate(r));
    await new Promise<void>((r) => setImmediate(r));

    // 27th concurrent caller hits queue busy limit immediately
    const overflowRes = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-Q-26",
      ticketType: "OUTGOING",
      weight: 10,
    });
    expect(overflowRes.success).toBe(false);
    expect(overflowRes.message).toContain("queue busy");

    // Advancing past 10s evicts queued entries with timeout error cleanly
    await vi.advanceTimersByTimeAsync(10_500);
    const queuedResults = await Promise.all(queuedPromises);
    for (const r of queuedResults) {
      expect(r.success).toBe(false);
      expect(r.message).toContain("timed out");
    }

    // Release holder and confirm slot returns to idle so a subsequent request works
    state.txGate = null;
    releaseHolder();
    const holderRes = await holderPromise;
    expect(holderRes.success).toBe(true);

    const postRecovery = await createWeighbridgeTicket({
      vehicleNumber: "KL-09-Q-RECOVERED",
      ticketType: "OUTGOING",
      weight: 12,
    });
    expect(postRecovery.success).toBe(true);
  });
});
