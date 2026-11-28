import { beforeAll, it, expect, vi } from 'vitest';
import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';

const state = vi.hoisted(() => ({
  db: null as any,
  online: true,
  mockSupabase: null as any,
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ getDb: async () => state.db }));
vi.mock('@/lib/sync/connectivity', () => ({ checkOnlineStatus: async () => state.online }));
vi.mock('@/lib/supabase/client-sync', () => ({ createSyncClient: async () => state.mockSupabase }));

import { requestSaleRemarksEdit, decideChangeRequest } from '@/app/actions/change-requests';
import { pollWebsiteApprovals, triggerSync } from '@/app/actions/sync';
import { WEBSITE_MAPPING_PREFIX } from '@/lib/website/decision-bridge';
import { syncWebsiteApprovals } from '@/lib/website/runner';
import { ENROLLMENT_KEY, CONTROL_PRINCIPAL_KEY, newSessionToken } from '@/lib/identity/service';

const db = new PrismaClient();
state.db = db;

let workerId = '';
let ownerId = '';
let workerToken = '';
let ownerToken = '';
let materialId = '';

beforeAll(async () => {
  const mkUser = (name: string) =>
    db.appUser.create({ data: { name, pinHash: randomUUID(), pinSalt: randomUUID(), role: 'worker' } });
  const mkSession = async (userId: string) => {
    const token = newSessionToken();
    await db.authSession.create({ data: { userId, token, expiresAt: new Date(Date.now() + 3600_000) } });
    return token;
  };

  workerId = (await mkUser('P61 Worker')).id;
  ownerId = (await mkUser('P61 Owner')).id;
  workerToken = await mkSession(workerId);
  ownerToken = await mkSession(ownerId);

  await db.appMeta.upsert({ where: { key: ENROLLMENT_KEY }, create: { key: ENROLLMENT_KEY, value: 'true' }, update: { value: 'true' } });
  await db.appMeta.upsert({ where: { key: CONTROL_PRINCIPAL_KEY }, create: { key: CONTROL_PRINCIPAL_KEY, value: ownerId }, update: { value: ownerId } });
  await db.appMeta.upsert({ where: { key: 'quarry_site_id' }, create: { key: 'quarry_site_id', value: 'palakkad-main' }, update: { value: 'palakkad-main' } });
  await db.appMeta.upsert({
    where: { key: WEBSITE_MAPPING_PREFIX + 'cloud-owner-uid' },
    create: { key: WEBSITE_MAPPING_PREFIX + 'cloud-owner-uid', value: JSON.stringify({ version: 1, id: ownerId, name: 'P61 Owner', active: true }) },
    update: { value: JSON.stringify({ version: 1, id: ownerId, name: 'P61 Owner', active: true }) },
  });

  materialId = (await db.material.create({ data: { materialName: 'P61 Aggregate', ratePerCft: 55 } })).id;
});

function createMockSupabase(opts?: { remoteSiteId?: string | null }) {
  const remoteSiteId = opts && 'remoteSiteId' in opts ? opts.remoteSiteId : 'palakkad-main';
  const mirroredRequests = new Map<string, any>();
  const intents: Array<any> = [];
  const principals = new Map<string, { principal_id: string; active: boolean }>([
    ['cloud-owner-uid', { principal_id: ownerId, active: true }],
  ]);
  const claimFences = new Map<string, string>();
  const rpcCalls: Array<{ fn: string; args: any }> = [];
  let ackCount = 0;

  const client = {
    from(table: string) {
      return {
        upsert: async (rows: any) => {
          const list = Array.isArray(rows) ? rows : [rows];
          if (table === 'website_change_requests') {
            for (const row of list) mirroredRequests.set(row.id, row);
          }
          return { error: null };
        },
        select: () => {
          const filters: Record<string, any> = {};
          const q: any = {
            eq: (col: string, val: any) => { filters[col] = val; return q; },
            gt: () => q,
            is: (col: string, val: any) => { filters[col] = val; return q; },
            order: async () => {
              if (table === 'website_decision_intents') {
                return {
                  data: intents.filter((r) => (filters.acknowledged_at === null ? r.acknowledged_at === null : true)),
                  error: null,
                };
              }
              return { data: [], error: null };
            },
            maybeSingle: async () => {
              if (table === 'global_settings') {
                return {
                  data: remoteSiteId === null ? null : { id: 'default', quarry_site_id: remoteSiteId },
                  error: null,
                };
              }
              return { data: null, error: null };
            },
            single: async () => {
              if (table === 'website_approver_principals') {
                const row = principals.get(filters.supabase_user_id);
                return row ? { data: row, error: null } : { data: null, error: { code: 'PGRST116', message: 'Not found' } };
              }
              return { data: null, error: null };
            },
          };
          return q;
        },
      };
    },
    async rpc(fn: string, args: any) {
      rpcCalls.push({ fn, args });
      if (fn === 'website_claim_decision') {
        const intent = intents.find((i) => i.acknowledged_at === null);
        if (!intent || intent.id !== args.p_id || claimFences.has(intent.id)) return { data: null, error: null };
        const fence = randomUUID();
        claimFences.set(intent.id, fence);
        return { data: fence, error: null };
      }
      if (fn === 'website_acknowledge_decision') {
        const intent = intents.find((i) => i.id === args.p_id);
        if (!intent || claimFences.get(intent.id) !== args.p_fence) return { data: false, error: { message: 'Stale fence' } };
        if (!intent.acknowledged_at) {
          ackCount++;
          intent.acknowledged_at = new Date().toISOString();
          intent.result = args.p_receipt;
        }
        return { data: true, error: null };
      }
      return { data: null, error: { message: `Unexpected rpc: ${fn}` } };
    },
  };

  return { client, mirroredRequests, intents, rpcCalls, getAckCount: () => ackCount };
}

it('P6.1: MBM_WEBSITE_BRIDGE_ENABLED=false halts bridge polling cleanly while local approval still works', async () => {
  const mock = createMockSupabase();
  state.mockSupabase = mock.client;

  const sale = await db.outgoingSale.create({
    data: {
      saleDate: new Date('2026-01-10T00:00:00'),
      bookNumber: 2, pageNumber: 1, vehicleNumber: 'KL 09 P6 0001',
      partyName: 'Local Fallback Buyer', materialId, materialName: 'P61 Aggregate',
      ratePerCft: 55, qty: 10, amount: 550, finalAmount: 550, remarks: 'original-local',
    },
  });
  const req = await requestSaleRemarksEdit(
    { saleId: sale.id, proposedRemarks: 'approved-locally', reason: 'Local review', idempotencyKey: randomUUID() },
    workerToken,
  );
  if (!req.success) throw new Error('Expected request filing to succeed');

  vi.stubEnv('MBM_WEBSITE_BRIDGE_ENABLED', 'false');
  try {
    expect(await syncWebsiteApprovals()).toEqual({ state: 'DISABLED', receipts: [] });
    expect(await pollWebsiteApprovals()).toEqual({ state: 'DISABLED', appliedCount: 0 });
    expect(mock.mirroredRequests.size).toBe(0);
    expect(mock.rpcCalls).toHaveLength(0);

    // Local PIN/actor approval continues working even with bridge disabled
    const localDecision = await decideChangeRequest(req.request.id, { approve: true, note: 'Owner verified locally' }, ownerToken);
    expect(localDecision.success).toBe(true);
    expect((await db.outgoingSale.findUniqueOrThrow({ where: { id: sale.id } })).remarks).toBe('approved-locally');
  } finally {
    vi.unstubAllEnvs();
  }
});

it('P6.1: syncWebsiteApprovals enforces verifyQuarrySiteLock before touching bridge tables', async () => {
  const mismatch = createMockSupabase({ remoteSiteId: 'other-quarry-site' });
  state.mockSupabase = mismatch.client;
  await expect(syncWebsiteApprovals()).rejects.toThrow(/Site mismatch/);
  expect(mismatch.mirroredRequests.size).toBe(0);
  expect(mismatch.rpcCalls).toHaveLength(0);
});

it('P6.1: full triggerSync round-trip mirrors PENDING request -> claims APPROVED decision -> applies -> acknowledges once cleanly & idempotently', async () => {
  const mock = createMockSupabase();
  state.mockSupabase = mock.client;

  const sale = await db.outgoingSale.create({
    data: {
      saleDate: new Date('2026-01-11T00:00:00'),
      bookNumber: 2, pageNumber: 2, vehicleNumber: 'KL 09 P6 0002',
      partyName: 'Bridge E2E Buyer', materialId, materialName: 'P61 Aggregate',
      ratePerCft: 55, qty: 12, amount: 660, finalAmount: 660, remarks: 'before-bridge',
    },
  });
  const req = await requestSaleRemarksEdit(
    { saleId: sale.id, proposedRemarks: 'after-bridge', reason: 'Website approved edit', idempotencyKey: randomUUID() },
    workerToken,
  );
  if (!req.success) throw new Error('Expected request filing to succeed');

  // Step 1: First triggerSync pushes PENDING ChangeRequest to website_change_requests
  const firstSync = await triggerSync();
  expect(firstSync.status).toBe('IDLE');
  const mirroredBefore = mock.mirroredRequests.get(req.request.id);
  expect(mirroredBefore?.status).toBe('PENDING');
  expect(JSON.stringify(mirroredBefore)).not.toMatch(/pinHash|pinSalt|adminPin|deletePin|password/);

  // Step 2: Simulate owner approving on website (queued intent in website_decision_intents)
  const intentId = randomUUID();
  mock.intents.push({
    id: intentId,
    request_id: req.request.id,
    approve: true,
    note: 'Approved via Owner Dashboard',
    issuer_user_id: 'cloud-owner-uid',
    created_at: new Date().toISOString(),
    acknowledged_at: null,
  });

  // Step 3: Poll picks up APPROVED intent, applies locally, acks once, re-mirrors APPLIED
  const poll1 = await pollWebsiteApprovals();
  expect(poll1).toEqual({ state: 'CHECKED', appliedCount: 1 });
  expect(mock.getAckCount()).toBe(1);
  expect((await db.outgoingSale.findUniqueOrThrow({ where: { id: sale.id } })).remarks).toBe('after-bridge');
  expect((await db.changeRequest.findUniqueOrThrow({ where: { id: req.request.id } })).status).toBe('APPLIED');
  expect(mock.mirroredRequests.get(req.request.id)?.status).toBe('APPLIED');

  // Step 4: Replay poll stays idempotent (zero duplicate ACK or sale mutation)
  const auditCountBeforeReplay = await db.auditLog.count({ where: { entityName: 'Sale', entityId: sale.id } });
  const poll2 = await pollWebsiteApprovals();
  expect(poll2).toEqual({ state: 'CHECKED', appliedCount: 0 });
  expect(mock.getAckCount()).toBe(1);
  expect(await db.auditLog.count({ where: { entityName: 'Sale', entityId: sale.id } })).toBe(auditCountBeforeReplay);
});
