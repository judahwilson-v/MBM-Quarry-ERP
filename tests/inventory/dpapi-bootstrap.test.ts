import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({ db: null as any }));
vi.mock("@/lib/prisma", () => ({ getDb: async () => state.db }));
vi.mock("@/lib/sync/auto-sync", () => ({ triggerAutoSync: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { bootstrapFirstRunIdentity, saveUser } from "@/app/actions/users";
import { login, requireActor, requirePrivilegedActor } from "@/app/actions/auth";
import { requireControlActor } from "@/lib/identity/control";
import { parseWebsiteOwnerMapping } from "@/lib/website/owner-mapping";
import { WEBSITE_MAPPING_PREFIX } from "@/lib/website/decision-bridge";
import { initializeDatabase } from "@/lib/bootstrap";
import { ENROLLMENT_KEY } from "@/lib/identity/service";

let tempRoot: string | null = null;
let prevMbmTestRoot: string | undefined;
let seq = 0;

async function createIsolatedDb(): Promise<PrismaClient> {
  if (process.env.MBM_TEST_ROOT) {
    const file = path.join(process.env.MBM_TEST_ROOT, `dpapi-boot-${++seq}.db`);
    copyFileSync(path.join(process.env.MBM_TEST_ROOT, "fixture.db"), file);
    return new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  }
  tempRoot = mkdtempSync(path.join(tmpdir(), "mbm-dpapi-boot-"));
  const file = path.join(tempRoot, "test.db");
  const db = new PrismaClient({ datasources: { db: { url: `file:${file}` } } });
  state.db = db;
  await initializeDatabase(db);
  return db;
}

describe("P2.6 & P3.5 Production First-Run Bootstrap, Owner Principals, and Site Lock", () => {
  beforeEach(async () => {
    prevMbmTestRoot = process.env.MBM_TEST_ROOT;
    state.db = await createIsolatedDb();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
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
        // Ignore transient Windows handle release delay
      }
      tempRoot = null;
    }
  });

  it("refuses production saveUser/control and rejects bootstrapFirstRunIdentity without valid MBM_SETUP_BOOT_TOKEN", async () => {
    delete process.env.MBM_TEST_ROOT;
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MBM_SETUP_BOOT_TOKEN", "0123456789abcdef0123456789abcdef");

    await expect(requireActor()).rejects.toThrow(/not configured/i);
    await expect(requireControlActor()).rejects.toThrow(/not configured/i);
    expect((await saveUser({ name: "EMP1", pin: "1234" })).success).toBe(false);

    const badBoot = await bootstrapFirstRunIdentity({
      bootToken: "wrong-token",
      quarryName: "MBM Palakkad",
      adminPin: "5544",
      deletePin: "6677",
      controlPrincipal: { name: "JUDAH", pin: "9901" },
      workers: [{ name: "EMP1", pin: "1101" }],
    });
    expect(badBoot.success).toBe(false);
    expect(badBoot.message).toMatch(/bootstrap token/i);
    expect(await state.db.appUser.count()).toBe(0);
  });

  it("atomically commissions JUDAH/VIJAI/AJAI + EMP1/EMP2 + website mappings + site lock in production and seals forever", async () => {
    delete process.env.MBM_TEST_ROOT;
    const validToken = "fedcba9876543210fedcba9876543210";
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MBM_SETUP_BOOT_TOKEN", validToken);

    const res = await bootstrapFirstRunIdentity({
      bootToken: validToken,
      quarryName: "MBM Palakkad Crusher",
      gstNumber: "32TESTGST001",
      quarrySiteId: "palakkad-main",
      adminPin: "5544",
      deletePin: "6677",
      controlPrincipal: { name: "JUDAH", pin: "9901", supabaseUid: "uid-judah-1" },
      additionalOwners: [
        { name: "VIJAI", pin: "9902", supabaseUid: "uid-vijai-2" },
        { name: "AJAI", pin: "9903", supabaseUid: "uid-ajai-3" },
      ],
      workers: [
        { name: "EMP1", pin: "1101" },
        { name: "EMP2", pin: "1102" },
      ],
    });

    expect(res.success).toBe(true);

    // Enrollment sealed; second bootstrap rejected immediately
    const enrolled = await state.db.appMeta.findUnique({ where: { key: ENROLLMENT_KEY } });
    expect(enrolled?.value).toBe("true");
    const siteLock = await state.db.appMeta.findUnique({ where: { key: "quarry_site_id" } });
    expect(siteLock?.value).toBe("palakkad-main");

    const secondTry = await bootstrapFirstRunIdentity({
      bootToken: validToken,
      quarryName: "Second",
      adminPin: "1111",
      deletePin: "2222",
      controlPrincipal: { name: "OTHER", pin: "3333" },
      workers: [{ name: "EMP3", pin: "4444" }],
    });
    expect(secondTry.success).toBe(false);
    expect(secondTry.message).toMatch(/already complete|permanently locked/i);

    // Website mappings strictly match owner-mapping contract and align principalId
    for (const [uid, expectedName] of [
      ["uid-judah-1", "JUDAH"],
      ["uid-vijai-2", "VIJAI"],
      ["uid-ajai-3", "AJAI"],
    ]) {
      const meta = await state.db.appMeta.findUnique({
        where: { key: `${WEBSITE_MAPPING_PREFIX}${uid}` },
      });
      const parsed = parseWebsiteOwnerMapping(meta?.value);
      expect(parsed).toMatchObject({ id: expectedName, name: expectedName, role: "website-owner" });
    }

    // All three owners hold control authority; workers do not; fake role label without mapping does not
    const judahLogin = await login("JUDAH", "9901");
    const vijaiLogin = await login("VIJAI", "9902");
    const ajaiLogin = await login("AJAI", "9903");
    const emp1Login = await login("EMP1", "1101");
    expect(judahLogin.success && vijaiLogin.success && ajaiLogin.success && emp1Login.success).toBe(true);

    await expect(requirePrivilegedActor(judahLogin.token)).resolves.toMatchObject({ name: "JUDAH" });
    await expect(requirePrivilegedActor(vijaiLogin.token)).resolves.toMatchObject({ name: "VIJAI" });
    await expect(requirePrivilegedActor(ajaiLogin.token)).resolves.toMatchObject({ name: "AJAI" });
    await expect(requirePrivilegedActor(emp1Login.token)).rejects.toThrow(/Privileged controls/i);

    // Zero PINs, scrypt hashes, salts, or boot tokens written into AuditLog
    const audits = await state.db.auditLog.findMany();
    const joined = JSON.stringify(audits);
    for (const secret of ["9901", "9902", "9903", "1101", "1102", "5544", "6677", validToken, "pinHash", "pinSalt"]) {
      expect(joined).not.toContain(secret);
    }
  });

  it("supports website-only additional owners (supabaseUid without desktop PIN) cleanly", async () => {
    delete process.env.MBM_TEST_ROOT;
    const validToken = "fedcba9876543210fedcba9876543210";
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MBM_SETUP_BOOT_TOKEN", validToken);

    const res = await bootstrapFirstRunIdentity({
      bootToken: validToken,
      quarryName: "MBM Palakkad Crusher",
      quarrySiteId: "palakkad-main",
      adminPin: "5544",
      deletePin: "6677",
      controlPrincipal: { name: "JUDAH", pin: "9901", supabaseUid: "uid-judah-1" },
      additionalOwners: [
        { name: "VIJAI", supabaseUid: "uid-vijai-2" },
      ],
      workers: [{ name: "EMP1", pin: "1101" }],
    });
    expect(res.success).toBe(true);

    const vijaiMeta = await state.db.appMeta.findUnique({
      where: { key: `${WEBSITE_MAPPING_PREFIX}uid-vijai-2` },
    });
    expect(parseWebsiteOwnerMapping(vijaiMeta?.value)).toEqual({
      id: "VIJAI",
      name: "VIJAI",
      role: "website-owner",
    });
    expect(await state.db.appUser.findUnique({ where: { name: "VIJAI" } })).toBeNull();
  });
});
