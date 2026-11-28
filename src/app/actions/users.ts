"use server";

import { getDb } from "@/lib/prisma";
import { verifyEditPassword, isEnrollmentComplete, requirePrivilegedActor } from "@/app/actions/auth";
import { writeAuditEvent } from "@/lib/domain";
import { stripCredentialFields } from "@/lib/settings/internal";
import { enqueueOutboxEvent } from "@/lib/sync/outbox";
import { sanitizeError } from "@/lib/utils/sanitize-error";
import {
  ENROLLMENT_KEY,
  CONTROL_PRINCIPAL_KEY,
  OWNER_PRINCIPALS_KEY,
  hashPin,
  verifySetupBootToken,
  isIdentitySetupCompatibilityMode,
} from "@/lib/identity/service";
import { WEBSITE_MAPPING_PREFIX } from "@/lib/website/decision-bridge";

// User changes after development/test bootstrap require a configured
// owner-authorized control principal, a valid session, and the admin PIN.
// No role label or shared PIN grants authority. The prototype has no real
// principal-enrollment action; unconfigured control paths stay unavailable.
// New user PINs are scrypt-hashed and omitted from audit/sync/returns.
async function requireControl(pin: string | undefined, sessionToken: string | undefined) {
  const actor = await requirePrivilegedActor(sessionToken);
  if (!actor) throw new Error("A valid login session is required to manage users.");
  if (!pin || !(await verifyEditPassword(pin))) {
    throw new Error("Admin PIN is required to manage users.");
  }
  return actor;
}

export async function listUsers() {
  const db = await getDb();
  const users = await db.appUser.findMany({ orderBy: { createdAt: "asc" } });
  return users.map((u) => ({ id: u.id, name: u.name, role: u.role, active: u.active, createdAt: u.createdAt }));
}

export async function saveUser(input: { name: string; pin: string; role?: string }, adminPin?: string, sessionToken?: string) {
  try {
    // Bootstrap: the first-ever user (install still in setup mode, enrollment
    // not complete) needs no admin PIN or session - there is nobody who could
    // hold one yet. After enrollment every user change requires a validated
    // session AND the admin PIN.
    let actorName = "system";
    if (await isEnrollmentComplete()) {
      actorName = (await requireControl(adminPin, sessionToken)).name;
    } else if (!isIdentitySetupCompatibilityMode()) {
      throw new Error("Owner-authorized enrollment is not configured in this build.");
    }
    const name = input.name?.trim();
    if (!name) throw new Error("Name is required.");
    if (!input.pin || input.pin.length < 4) throw new Error("PIN must be at least 4 digits.");
    const role = input.role === "approver" ? "approver" : "worker";
    const db = await getDb();
    const { hash, salt } = hashPin(input.pin);
    const user = await db.$transaction(async (tx) => {
      const existing = await tx.appUser.findUnique({ where: { name } });
      if (existing) throw new Error("A user with this name already exists.");
      const row = await tx.appUser.create({ data: { name, pinHash: hash, pinSalt: salt, role } });
      // First enrolled user closes setup mode permanently. This flag is
      // persistent enrollment state: deactivating or deleting every user
      // later must never reopen unauthenticated writes.
      await tx.appMeta.upsert({ where: { key: ENROLLMENT_KEY }, update: { value: "true" }, create: { key: ENROLLMENT_KEY, value: "true" } });
      // Audit WITHOUT any credential material.
      await writeAuditEvent(tx, { entityName: "AppUser", entityId: row.id, action: "create", role: actorName, after: { id: row.id, name: row.name, role: row.role, active: row.active } });
      return row;
    });
    return { success: true as const, id: user.id, name: user.name, role: user.role };
  } catch (error: any) {
    return { success: false as const, message: error?.message || "Could not save user." };
  }
}

export async function resetUserPin(id: string, newPin: string, adminPin?: string, sessionToken?: string) {
  try {
    const actor = await requireControl(adminPin, sessionToken);
    if (!newPin || newPin.length < 4) throw new Error("PIN must be at least 4 digits.");
    const db = await getDb();
    const { hash, salt } = hashPin(newPin);
    await db.$transaction(async (tx) => {
      const user = await tx.appUser.findUnique({ where: { id } });
      if (!user) throw new Error("User not found.");
      await tx.appUser.update({ where: { id }, data: { pinHash: hash, pinSalt: salt } });
      // Server-enforced: a PIN reset ends all existing sessions for the user.
      await tx.authSession.deleteMany({ where: { userId: id } });
      await writeAuditEvent(tx, { entityName: "AppUser", entityId: id, action: "update", role: actor.name, after: { id, name: user.name, pinReset: true } });
    });
    return { success: true as const };
  } catch (error: any) {
    return { success: false as const, message: error?.message || "Could not reset PIN." };
  }
}

export async function setUserActive(id: string, active: boolean, adminPin?: string, sessionToken?: string) {
  try {
    const actor = await requireControl(adminPin, sessionToken);
    const db = await getDb();
    await db.$transaction(async (tx) => {
      const user = await tx.appUser.findUnique({ where: { id } });
      if (!user) throw new Error("User not found.");
      if (!active) {
        const [principal, ownersMeta] = await Promise.all([
          tx.appMeta.findUnique({ where: { key: CONTROL_PRINCIPAL_KEY } }),
          tx.appMeta.findUnique({ where: { key: OWNER_PRINCIPALS_KEY } }),
        ]);
        if (principal?.value === id) {
          throw new Error("Cannot deactivate the configured control identity. Owner-authorized recovery is not configured.");
        }
        if (ownersMeta?.value) {
          try {
            const ownerIds: string[] = JSON.parse(ownersMeta.value);
            if (Array.isArray(ownerIds) && ownerIds.includes(id)) {
              const otherActiveOwners = await tx.appUser.count({
                where: { id: { in: ownerIds.filter((oid) => oid !== id) }, active: true },
              });
              if (otherActiveOwners === 0) {
                throw new Error("Cannot deactivate the last active owner principal.");
              }
            }
          } catch (e: any) {
            if (e?.message?.includes("last active owner")) throw e;
          }
        }
        // Deactivating the last active user would lock out all privileged
        // control (and must never reopen setup mode). Refuse it outright.
        const others = await tx.appUser.count({ where: { active: true, NOT: { id } } });
        if (user.active && others === 0) throw new Error("Cannot deactivate the last active user.");
      }
      await tx.appUser.update({ where: { id }, data: { active } });
      if (!active) {
        // Server-enforced: deactivation ends all of the user's sessions.
        // The enrollment flag is deliberately untouched: removing the last
        // active user must not reopen unauthenticated writes.
        await tx.authSession.deleteMany({ where: { userId: id } });
      }
      await writeAuditEvent(tx, { entityName: "AppUser", entityId: id, action: "update", role: actor.name, before: { active: user.active }, after: { id, name: user.name, active } });
    });
    return { success: true as const };
  } catch (error: any) {
    return { success: false as const, message: error?.message || "Could not update user." };
  }
}

export type BootstrapOwnerAccount = {
  name: string;
  pin?: string;
  supabaseUid?: string | null;
  principalId?: string | null;
};

export type BootstrapWorkerAccount = {
  name: string;
  pin: string;
};

export type BootstrapFirstRunInput = {
  bootToken?: string | null;
  quarryName: string;
  gstNumber?: string;
  adminPin: string;
  deletePin: string;
  controlPrincipal: BootstrapOwnerAccount & { pin: string };
  additionalOwners?: BootstrapOwnerAccount[];
  workers: BootstrapWorkerAccount[];
  quarrySiteId?: string;
};

export async function getBootstrapStatus() {
  try {
    const enrolled = await isEnrollmentComplete();
    return {
      enrolled,
      compatibilityMode: isIdentitySetupCompatibilityMode(),
      hasBootTokenConfigured: Boolean(process.env.MBM_SETUP_BOOT_TOKEN && process.env.MBM_SETUP_BOOT_TOKEN.length >= 16),
    };
  } catch {
    return {
      enrolled: false,
      compatibilityMode: isIdentitySetupCompatibilityMode(),
      hasBootTokenConfigured: false,
    };
  }
}

/**
 * Production-safe first-run commissioning (P2.6 + P3.5 + R5-08 + R5-09).
 * Atomically provisions GlobalSettings, JUDAH (control principal), co-owners
 * (VIJAI/AJAI), website approver mappings, EMP1/EMP2 workers, quarry site lock,
 * and ENROLLMENT_KEY, then locks closed permanently.
 */
export async function bootstrapFirstRunIdentity(input: BootstrapFirstRunInput) {
  try {
    if (await isEnrollmentComplete()) {
      throw new Error("Initial system setup is already complete. Bootstrap is permanently locked.");
    }

    const expectedBootConfigured = Boolean(process.env.MBM_SETUP_BOOT_TOKEN && process.env.MBM_SETUP_BOOT_TOKEN.length >= 16);
    if (!isIdentitySetupCompatibilityMode() || expectedBootConfigured) {
      if (!verifySetupBootToken(input?.bootToken)) {
        throw new Error("A valid one-time setup bootstrap token is required to commission this installation.");
      }
    }

    const quarryName = input?.quarryName?.trim();
    const gstNumber = input?.gstNumber?.trim() ?? "";
    const adminPin = input?.adminPin?.trim() ?? "";
    const deletePin = input?.deletePin?.trim() ?? "";
    const quarrySiteId = (input?.quarrySiteId?.trim() || "palakkad-main").toLowerCase();

    if (!quarryName) throw new Error("Quarry name is required.");
    if (adminPin.length < 4 || deletePin.length < 4) {
      throw new Error("Owner edit and delete PINs must each be at least 4 characters.");
    }
    if (!input?.controlPrincipal?.name?.trim() || !input?.controlPrincipal?.pin || input.controlPrincipal.pin.length < 4) {
      throw new Error("Primary owner account name and PIN (at least 4 digits) are required.");
    }
    if (!Array.isArray(input.workers) || input.workers.length === 0) {
      throw new Error("At least one operator account (e.g. EMP1) is required.");
    }

    const ownerAccounts = [input.controlPrincipal, ...(input.additionalOwners ?? [])].map((o, idx) => {
      const name = o.name?.trim() ?? "";
      const supabaseUid = o.supabaseUid?.trim() || null;
      const derivedPrincipal =
        o.principalId?.trim() ||
        (supabaseUid ? name.replace(/[^A-Za-z0-9_-]+/g, "_").toUpperCase() : "");
      return {
        isPrimary: idx === 0,
        name,
        pin: o.pin?.trim() ?? "",
        supabaseUid,
        principalId: derivedPrincipal || null,
      };
    });
    const workerAccounts = input.workers.map((w) => ({
      name: w.name?.trim() ?? "",
      pin: w.pin ?? "",
    }));

    const seenNames = new Set<string>();
    const seenPrincipals = new Set<string>();
    for (const acc of ownerAccounts) {
      if (!acc.name) throw new Error("All user accounts must have a name.");
      if (acc.isPrimary && acc.pin.length < 4) {
        throw new Error(`Account "${acc.name}" PIN must be at least 4 digits.`);
      }
      if (!acc.isPrimary && acc.pin && acc.pin.length < 4) {
        throw new Error(`Account "${acc.name}" PIN must be at least 4 digits.`);
      }
      if (!acc.isPrimary && !acc.pin && !acc.supabaseUid) {
        throw new Error(`Account "${acc.name}" requires either a PIN or a website Supabase UID.`);
      }
      const lower = acc.name.toLowerCase();
      if (seenNames.has(lower)) {
        throw new Error(`Duplicate account name: "${acc.name}".`);
      }
      seenNames.add(lower);
      if (acc.principalId) {
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(acc.principalId)) {
          throw new Error(`Invalid website principal ID format for owner "${acc.name}".`);
        }
        if (seenPrincipals.has(acc.principalId)) {
          throw new Error(`Duplicate website principal ID: "${acc.principalId}".`);
        }
        seenPrincipals.add(acc.principalId);
      }
    }
    for (const acc of workerAccounts) {
      if (!acc.name) throw new Error("All user accounts must have a name.");
      if (!acc.pin || acc.pin.length < 4) {
        throw new Error(`Account "${acc.name}" PIN must be at least 4 digits.`);
      }
      const lower = acc.name.toLowerCase();
      if (seenNames.has(lower)) {
        throw new Error(`Duplicate account name: "${acc.name}".`);
      }
      seenNames.add(lower);
    }

    for (const owner of ownerAccounts) {
      if (owner.supabaseUid && !/^[A-Za-z0-9_-]{1,128}$/.test(owner.supabaseUid)) {
        throw new Error(`Invalid website Supabase UID format for owner "${owner.name}".`);
      }
    }

    const db = await getDb();
    const summary = await db.$transaction(async (tx) => {
      const already = await tx.appMeta.findUnique({ where: { key: ENROLLMENT_KEY } });
      if (already?.value === "true") {
        throw new Error("Initial system setup is already complete. Bootstrap is permanently locked.");
      }

      const settings = await tx.globalSettings.upsert({
        where: { id: "default" },
        update: {
          quarryName,
          gstNumber,
          adminPin,
          deletePin,
          quarrySiteId,
        },
        create: {
          id: "default",
          quarryName,
          gstNumber,
          address: "",
          phone: "",
          defaultPrinter: "",
          backupFolder: "",
          adminPin,
          deletePin,
          quarrySiteId,
          enableWeighbridge: false,
          enableFleetMaintenance: false,
          enableCustomerPortal: false,
          enableCreditLocks: false,
        },
      });

      const createdOwners: Array<{ id: string; name: string; role: string }> = [];
      const websiteBindings: Array<{ id: string; name: string; supabaseUid: string }> = [];
      for (const owner of ownerAccounts) {
        let localOwnerId = owner.principalId;
        if (owner.pin) {
          const { hash, salt } = hashPin(owner.pin);
          const row = await tx.appUser.create({
            data: {
              ...(owner.principalId ? { id: owner.principalId } : {}),
              name: owner.name,
              pinHash: hash,
              pinSalt: salt,
              role: "owner",
              active: true,
            },
          });
          localOwnerId = row.id;
          createdOwners.push({ id: row.id, name: row.name, role: row.role });
        }
        if (owner.supabaseUid && localOwnerId) {
          websiteBindings.push({
            id: localOwnerId,
            name: owner.name,
            supabaseUid: owner.supabaseUid,
          });
        }
      }

      const controlUser = createdOwners[0];
      const createdWorkers: Array<{ id: string; name: string; role: string }> = [];
      for (const worker of workerAccounts) {
        const { hash, salt } = hashPin(worker.pin);
        const row = await tx.appUser.create({
          data: {
            name: worker.name,
            pinHash: hash,
            pinSalt: salt,
            role: "worker",
            active: true,
          },
        });
        createdWorkers.push({ id: row.id, name: row.name, role: row.role });
      }

      // Bind primary control principal & authorized co-owners
      await tx.appMeta.upsert({
        where: { key: CONTROL_PRINCIPAL_KEY },
        update: { value: controlUser.id },
        create: { key: CONTROL_PRINCIPAL_KEY, value: controlUser.id },
      });
      await tx.appMeta.upsert({
        where: { key: OWNER_PRINCIPALS_KEY },
        update: { value: JSON.stringify(createdOwners.map((o) => o.id)) },
        create: { key: OWNER_PRINCIPALS_KEY, value: JSON.stringify(createdOwners.map((o) => o.id)) },
      });

      // Bind website owner mappings (exact 4 sorted keys active,id,name,version per owner-mapping.ts)
      for (const binding of websiteBindings) {
        const mapping = JSON.stringify({
          active: true,
          id: binding.id,
          name: binding.name,
          version: 1,
        });
        await tx.appMeta.upsert({
          where: { key: `${WEBSITE_MAPPING_PREFIX}${binding.supabaseUid}` },
          update: { value: mapping },
          create: { key: `${WEBSITE_MAPPING_PREFIX}${binding.supabaseUid}`, value: mapping },
        });
      }

      // Single-quarry lock (R5-09) and permanent enrollment seal
      await tx.appMeta.upsert({
        where: { key: "quarry_site_id" },
        update: { value: quarrySiteId },
        create: { key: "quarry_site_id", value: quarrySiteId },
      });
      await tx.appMeta.upsert({
        where: { key: ENROLLMENT_KEY },
        update: { value: "true" },
        create: { key: ENROLLMENT_KEY, value: "true" },
      });

      await writeAuditEvent(tx, {
        entityName: "GlobalSettings",
        entityId: settings.id,
        action: "create",
        role: controlUser.name,
        actorUserId: controlUser.id,
        actorName: controlUser.name,
        after: stripCredentialFields(settings),
      });
      await enqueueOutboxEvent(tx, {
        entityType: "GlobalSettings",
        entityId: settings.id,
        operation: "create",
        payload: stripCredentialFields(settings),
      });

      for (const u of [...createdOwners, ...createdWorkers]) {
        await writeAuditEvent(tx, {
          entityName: "AppUser",
          entityId: u.id,
          action: "create",
          role: controlUser.name,
          actorUserId: controlUser.id,
          actorName: controlUser.name,
          after: { id: u.id, name: u.name, role: u.role, active: true },
        });
      }

      await writeAuditEvent(tx, {
        entityName: "FirstRunBootstrap",
        entityId: controlUser.id,
        action: "create",
        role: controlUser.name,
        actorUserId: controlUser.id,
        actorName: controlUser.name,
        after: {
          quarrySiteId,
          ownersProvisioned: createdOwners.map((o) => o.name),
          workersProvisioned: createdWorkers.map((w) => w.name),
          websiteBindingsCount: websiteBindings.length,
        },
      });

      return {
        controlPrincipalId: controlUser.id,
        ownersCreated: createdOwners.map((o) => ({ id: o.id, name: o.name, role: o.role })),
        workersCreated: createdWorkers.map((w) => ({ id: w.id, name: w.name, role: w.role })),
        quarrySiteId,
      };
    });

    return { success: true as const, ...summary };
  } catch (error: any) {
    return {
      success: false as const,
      message: sanitizeError(error, "Could not complete first-run system setup."),
    };
  }
}
