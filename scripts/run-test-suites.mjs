import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mbm-unified-tests-"));
const baseEnv = {
  ...process.env,
  HOME: tmp,
  TMPDIR: tmp,
  TEMP: tmp,
  TMP: tmp,
  TZ: process.env.TZ || "Asia/Kolkata",
  VITE_CONFIG_NATIVE_IGNORE_WARNING: "true",
  NODE_OPTIONS: "--require=./tests/money-correctness/network-deny.cjs",
  DATABASE_URL: `file:${tmp.replace(/\\/g, "/")}/fixture.db`,
  MBM_TEST_ROOT: tmp,
};

function run(cmdArgs, envOverride = {}) {
  const result = spawnSync(process.execPath, cmdArgs, {
    cwd: root,
    env: { ...baseEnv, ...envOverride },
    stdio: "inherit",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Command failed (${result.status}): node ${cmdArgs.join(" ")}`);
  }
}

const vitestBin = path.resolve(root, "node_modules/vitest/vitest.mjs");
const prismaBin = path.resolve(root, "node_modules/prisma/build/index.js");

const FIXTURE_SUITES = [
  { label: "inventory-units", config: "tests/inventory/vitest.config.ts", files: ["tests/inventory/units.test.ts"] },
  { label: "money-correctness", config: "tests/money-correctness/vitest.config.ts" },
  { label: "request-approval", config: "tests/request-approval/vitest.config.ts" },
  { label: "worker-identity", config: "tests/worker-identity/vitest.config.ts" },
  { label: "backup-snapshot", config: "tests/backup-snapshot/vitest.config.ts" },
  { label: "export-snapshot", config: "tests/export-snapshot/vitest.config.ts" },
  { label: "settings-read-split", config: "tests/settings-read-split/vitest.config.ts" },
  { label: "carry-forward", config: "tests/carry-forward/vitest.config.ts" },
  { label: "cashbook-shared", config: "tests/cashbook-shared/vitest.config.ts" },
  { label: "f08-tx-atomicity", config: "tests/f08-tx-atomicity/vitest.config.ts" },
  { label: "f09-vehicles-atomicity", config: "tests/f09-vehicles-atomicity/vitest.config.ts" },
  { label: "financial-followthrough", config: "tests/financial-followthrough/vitest.config.ts" },
  { label: "inline-date-contract", config: "tests/inline-date-contract/vitest.config.ts" },
  { label: "iss-02-heading-refresh", config: "tests/iss-02-heading-refresh/vitest.config.ts" },
  { label: "payment-mode-diagnostic", config: "tests/payment-mode-diagnostic/vitest.config.ts" },
  { label: "transfer-idempotency", config: "tests/transfer-idempotency/vitest.config.ts" },
];

const SYNC_DIAGNOSTIC_FILES = fs
  .readdirSync(path.join(root, "tests/sync-diagnostic"))
  .filter((name) => name.endsWith(".test.ts") && name !== "process-bootstrap.test.ts")
  .sort()
  .map((name) => `tests/sync-diagnostic/${name}`);

try {
  const ddlResult = spawnSync(
    process.execPath,
    [prismaBin, "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { cwd: root, env: baseEnv, encoding: "utf8" }
  );
  if (ddlResult.status !== 0) {
    throw new Error(`prisma migrate diff failed: ${ddlResult.stderr || ddlResult.stdout}`);
  }
  const fixtureSql = path.join(tmp, "fixture.sql");
  fs.writeFileSync(fixtureSql, ddlResult.stdout, "utf8");
  run([prismaBin, "db", "execute", "--file", fixtureSql, "--url", baseEnv.DATABASE_URL]);

  const fixtureDb = path.join(tmp, "fixture.db");
  for (const suite of FIXTURE_SUITES) {
    console.log(`\n=== Running suite: ${suite.label} ===`);
    const suiteDb = path.join(tmp, `suite-${suite.label}.db`);
    fs.copyFileSync(fixtureDb, suiteDb);
    run([vitestBin, "run", "--config", suite.config, ...(suite.files ?? [])], {
      DATABASE_URL: `file:${suiteDb.replace(/\\/g, "/")}`,
    });
  }

  console.log("\n=== Running suite: sync-diagnostic (16 cross-platform specs) ===");
  const syncDiagDb = path.join(tmp, "suite-sync-diagnostic.db");
  fs.copyFileSync(fixtureDb, syncDiagDb);
  run([vitestBin, "run", "--config", "tests/sync-diagnostic/vitest.config.ts", ...SYNC_DIAGNOSTIC_FILES], {
    DATABASE_URL: `file:${syncDiagDb.replace(/\\/g, "/")}`,
  });

  console.log("\n=== Running suite: vehicle-import (isolated copy) ===");
  const viDb = path.join(tmp, "vehicle-import.db");
  fs.copyFileSync(fixtureDb, viDb);
  run([vitestBin, "run", "--config", "tests/vehicle-import/vitest.config.ts"], {
    DATABASE_URL: `file:${viDb.replace(/\\/g, "/")}`,
  });

  if (process.platform === "win32") {
    console.log("\n=== Running suite: restore-gates (Windows-compatible subset) ===");
    const brDb = path.join(tmp, "suite-backup-restore.db");
    const rcDb = path.join(tmp, "suite-restore-control.db");
    fs.copyFileSync(fixtureDb, brDb);
    fs.copyFileSync(fixtureDb, rcDb);
    run([vitestBin, "run", "--config", "tests/backup-restore/vitest.config.ts", "tests/backup-restore/restore-retained-client.test.ts"], {
      DATABASE_URL: `file:${brDb.replace(/\\/g, "/")}`,
    });
    run([vitestBin, "run", "--config", "tests/restore-control/vitest.config.ts", "tests/restore-control/foundation.test.ts"], {
      DATABASE_URL: `file:${rcDb.replace(/\\/g, "/")}`,
    });
  } else {
    console.log("\n=== Running suite: backup-restore & restore-control (full POSIX) ===");
    const brDb = path.join(tmp, "suite-backup-restore.db");
    const rcDb = path.join(tmp, "suite-restore-control.db");
    fs.copyFileSync(fixtureDb, brDb);
    fs.copyFileSync(fixtureDb, rcDb);
    run([vitestBin, "run", "--config", "tests/backup-restore/vitest.config.ts"], {
      DATABASE_URL: `file:${brDb.replace(/\\/g, "/")}`,
    });
    run([vitestBin, "run", "--config", "tests/restore-control/vitest.config.ts"], {
      DATABASE_URL: `file:${rcDb.replace(/\\/g, "/")}`,
    });
  }

  console.log("\n=== Running suite: website-bridge ===");
  run([path.resolve(root, "tests/website-bridge/runner.mjs")]);

  console.log("\n✅ All unified fixture suites completed successfully.");
} finally {
  try {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Ignore transient OS cleanup lock
  }
}
