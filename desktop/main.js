const { app, BrowserWindow, dialog, Notification, ipcMain, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { spawn } = require("child_process");
const http = require("http");
const net = require("net");
const { autoUpdater } = require("electron-updater");
const log = require("electron-log");

// Configure autoUpdater logger
log.transports.file.level = "info";
autoUpdater.logger = log;

const ALLOWED_SYNC_ENV_KEYS = new Set([
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "MBM_SYNC_USERNAME",
  "MBM_SYNC_PASSWORD",
  "MBM_SYNC_USER_ID",
]);

function getSyncCredentialsPath() {
  return path.join(app.getPath("userData"), "sync-credentials.enc");
}

function sanitizeSyncCredentials(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const key of ALLOWED_SYNC_ENV_KEYS) {
    if (typeof raw[key] === "string" && raw[key].trim()) {
      out[key] = raw[key].trim();
    }
  }
  return out;
}

// Read Windows DPAPI-encrypted sync credentials from userData (never bundled
// in installer resources, source files, or logs).
function readSyncCredentials() {
  const credPath = getSyncCredentialsPath();
  if (!fs.existsSync(credPath)) return {};
  try {
    if (!safeStorage.isEncryptionAvailable()) {
      console.error("safeStorage encryption unavailable; refusing to decode stored sync credentials.");
      return {};
    }
    const encrypted = fs.readFileSync(credPath);
    const decrypted = safeStorage.decryptString(encrypted);
    return sanitizeSyncCredentials(JSON.parse(decrypted));
  } catch (err) {
    console.error("Failed to decrypt sync-credentials.enc:", err.message);
    return {};
  }
}

function writeSyncCredentials(creds) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows DPAPI encryption (safeStorage) is unavailable on this machine.");
  }
  const clean = sanitizeSyncCredentials(creds);
  if (!clean.MBM_SYNC_USERNAME || !clean.MBM_SYNC_PASSWORD || !clean.MBM_SYNC_USER_ID || !clean.NEXT_PUBLIC_SUPABASE_URL || !clean.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error("All Supabase URL, public client key, and sync account credentials are required.");
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(clean.NEXT_PUBLIC_SUPABASE_URL);
  } catch {
    throw new Error("Supabase URL is invalid.");
  }
  if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== "slgkzhchczgvfhryejqu.supabase.co") {
    throw new Error("Supabase project URL is restricted to the authorized MBM project.");
  }
  const targetDir = app.getPath("userData");
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
  const credPath = getSyncCredentialsPath();
  const tmpPath = `${credPath}.tmp-${process.pid}`;
  const cipher = safeStorage.encryptString(JSON.stringify(clean));
  fs.writeFileSync(tmpPath, cipher, { mode: 0o600 });
  fs.renameSync(tmpPath, credPath);
  return { username: clean.MBM_SYNC_USERNAME };
}

// Load production runtime env exclusively from DPAPI storage (P2.6).
// Legacy resources/env/production.env bundling is permanently removed (G-06).
function loadProductionEnv() {
  if (!app.isPackaged) return {};
  return readSyncCredentials();
}

function findPrismaEngineBinary(rootDir) {
  if (!fs.existsSync(rootDir)) return false;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      if (findPrismaEngineBinary(full)) return true;
    } else if (/query_engine.*\.node$/i.test(entry.name)) {
      return true;
    }
  }
  return false;
}

let mainWindow;
let splashWindow = null;
let nextProcess = null;
let serverPort = null;
let backupBootToken = null; // FULL66: module scope so the global backup function can present it
let isManualUpdateCheck = false;

// Function to find a free port
function getFreePort(startingPort) {
  return new Promise((resolve, reject) => {
    let port = startingPort;
    const server = net.createServer();
    server.listen(port, () => {
      server.once('close', () => {
        resolve(port);
      });
      server.close();
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        // Port is in use, try the next one
        resolve(getFreePort(port + 1));
      } else {
        reject(err);
      }
    });
  });
}

// Setup IPC Handlers
ipcMain.handle('check-updates', async () => {
  console.log("✓ IPC received: check-updates");
  isManualUpdateCheck = true;
  try {
    console.log("✓ checkForUpdatesAndNotify() called");
    return await autoUpdater.checkForUpdatesAndNotify();
  } catch (error) {
    console.error("Update check failed:", error);
    // Let the UI know it failed
    if (mainWindow) {
      mainWindow.webContents.send('updater-event', { type: 'error', error: error.message || 'Unknown error occurred.' });
    }
    isManualUpdateCheck = false;
    return null;
  }
});

ipcMain.handle('download-update', () => {
  console.log("✓ IPC received: download-update");
  autoUpdater.downloadUpdate();
});

ipcMain.handle('install-update', async (event, version) => {
  console.log("✓ IPC received: install-update. Creating pre-update backup...");
  if (typeof performDatabaseBackup === 'function') {
    await performDatabaseBackup(`pre-update-${version || 'manual'}`);
  }
  autoUpdater.quitAndInstall(false, true);
});

// AutoUpdater Event Forwarding
autoUpdater.on('checking-for-update', () => {
  console.log("✓ checking-for-update event");
  if (mainWindow) mainWindow.webContents.send('updater-event', { type: 'checking' });
});
autoUpdater.on('update-available', (info) => {
  console.log("✓ update-available event");
  if (mainWindow) mainWindow.webContents.send('updater-event', { type: 'available', info });
});
autoUpdater.on('update-not-available', (info) => {
  console.log("✓ update-not-available event");
  if (mainWindow) mainWindow.webContents.send('updater-event', { type: 'not-available', info });
});
autoUpdater.on('error', (err) => {
  const errMsg = err ? (err.message || String(err)) : 'Unknown update error';
  console.error("✓ autoUpdater error:", errMsg);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-event', { type: 'error', error: errMsg });
  }
});
autoUpdater.on('download-progress', (progressObj) => {
  console.log("✓ download-progress event");
  if (mainWindow) mainWindow.webContents.send('updater-event', { type: 'progress', progress: progressObj });
});
autoUpdater.on('update-downloaded', (info) => {
  console.log("✓ update-downloaded event");
  if (mainWindow) mainWindow.webContents.send('updater-event', { type: 'downloaded', info });
});

// Function to poll the port until Next.js is ready
function waitForServer(url, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    const checkServer = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error("Timeout waiting for Next.js server to boot."));
        return;
      }
      
      const req = http.get(url, (res) => {
        // Accept any 2xx (success) or 3xx (redirect) as "server is alive".
        // Next.js may return 307 when page.tsx redirects to /setup.
        if (res.statusCode >= 200 && res.statusCode < 400) {
          resolve();
        } else {
          setTimeout(checkServer, 500);
        }
      });
      
      req.on('error', () => {
        setTimeout(checkServer, 500);
      });
      
      req.end();
    };
    
    checkServer();
  });
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 600,
    height: 350,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    show: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function updateSplashStatus(msg) {
  if (splashWindow) {
    splashWindow.webContents.executeJavaScript(`
      const el = document.getElementById('status');
      if (el) el.innerText = '${msg}';
    `).catch(() => {});
  }
}

async function createWindow() {
  createSplashWindow();
  
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false, // Don't show until server is ready
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js")
    },
  });

  ipcMain.handle('print-silent', async (event, printerName, htmlContent) => {
    try {
      return new Promise((resolve) => {
        let printTarget = mainWindow;
        let hiddenWindow = null;
        
        const doPrint = (targetWindow) => {
          targetWindow.webContents.print({
            silent: true,
            printBackground: true,
            deviceName: printerName || ''
          }, (success, failureReason) => {
            if (!success) console.error("Silent print failed:", failureReason);
            resolve({ success, error: failureReason });
            if (hiddenWindow) hiddenWindow.close();
          });
        };

        if (htmlContent) {
          hiddenWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
          hiddenWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
          hiddenWindow.webContents.on('did-finish-load', () => {
            setTimeout(() => doPrint(hiddenWindow), 500); // Give it a moment to render fonts
          });
        } else {
          doPrint(printTarget);
        }
      });
    } catch (err) {
      console.error('Silent print exception:', err);
      return { success: false, error: err.message };
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (splashWindow) {
      splashWindow.close();
    }
    mainWindow.show();
  });

  if (app.isPackaged) {
    console.log("Running in packaged mode (v2)");
    
    // 1. Setup Database Path
    const userDataPath = app.getPath("userData");
    const dbName = "quarry.db";
    const dbPath = path.join(userDataPath, dbName);

    // P2.2: Fresh install creates DB via initializeDatabase() (migrations 001-008).
    // No bundled local.db needed — ensure userData dir exists.
    if (!fs.existsSync(userDataPath)) {
      fs.mkdirSync(userDataPath, { recursive: true });
    }
    if (!fs.existsSync(dbPath)) {
      updateSplashStatus("PREPARING FIRST RUN...");
      console.log("Fresh install detected — DB will be created by initializeDatabase()");
    }

    const dbUrlFormatted = dbPath.replace(/\\/g, '/');
    const databaseUrl = `file:${dbUrlFormatted}`;
    console.log("Using Database URL:", databaseUrl);
    
    let nextjsLog = "";

    // 2. Start Next.js Server dynamically
    try {
      serverPort = await getFreePort(4000);
      console.log(`Found free port for Next.js: ${serverPort}`);
      
      const serverPath = path.join(process.resourcesPath, "standalone", "server.js");

      // Read VERSION file
      let appVersion = app.getVersion();
      let buildDate = "Unknown";
      try {
        const versionFile = path.join(process.resourcesPath, "app.asar", "VERSION");
        if (fs.existsSync(versionFile)) {
          const content = fs.readFileSync(versionFile, "utf-8");
          const versionMatch = content.match(/VERSION=(.*)/);
          const dateMatch = content.match(/BUILD_DATE=(.*)/);
          if (versionMatch) appVersion = versionMatch[1].trim();
          if (dateMatch) buildDate = dateMatch[1].trim();
        }
      } catch (e) {
        console.error("Failed to read VERSION", e);
      }

      const productionEnvVars = loadProductionEnv();

      // FULL66 & P2.6: per-boot machine credentials passed ONLY to child via env,
      // never persisted to disk and never logged.
      backupBootToken = crypto.randomBytes(32).toString("hex");
      const setupBootToken = crypto.randomBytes(32).toString("hex");
      global.__mbmSetupBootToken = setupBootToken;
      const backupDirForServer = path.join(app.getPath('documents'), 'MBM-Backups');

      const env = {
        ...process.env,
        ...productionEnvVars,
        MBM_BACKUP_BOOT_TOKEN: backupBootToken,
        MBM_BACKUP_DIR: backupDirForServer,
        MBM_SETUP_BOOT_TOKEN: setupBootToken,
        PORT: serverPort.toString(),
        NODE_ENV: "production",
        DATABASE_URL: databaseUrl,
        ELECTRON_RUN_AS_NODE: "1",
        NEXT_PUBLIC_APP_VERSION: appVersion,
        NEXT_PUBLIC_BUILD_DATE: buildDate
      };

      nextProcess = spawn(process.execPath, [serverPath], {
        env,
        cwd: path.join(process.resourcesPath, "standalone"),
      });

      nextProcess.stdout.on("data", (data) => {
        const str = data.toString();
        nextjsLog += str;
        console.log(`Next.js: ${str}`);
      });

      nextProcess.stderr.on("data", (data) => {
        const str = data.toString();
        nextjsLog += str;
        console.error(`Next.js Error: ${str}`);
      });
      
      nextProcess.on("exit", (code) => {
        console.log(`Next.js process exited with code ${code}`);
      });

      // 3. Wait for the server to be ready before loading
      const url = `http://localhost:${serverPort}`;
      updateSplashStatus("BOOTING NEXT.JS ENGINE...");
      console.log(`Waiting for Next.js to be reachable at ${url}...`);
      await waitForServer(url);
      updateSplashStatus("SYSTEM READY. LOADING UI...");
      console.log(`Next.js is ready. Loading window.`);
      mainWindow.loadURL(url);
      
      // Now that the UI is loaded, check for updates
      console.log("Checking for auto-updates...");
      autoUpdater.autoDownload = false; // Prompt before download
      autoUpdater.autoInstallOnAppQuit = true;
      autoUpdater.checkForUpdates().catch(err => {
        console.error("Auto-update check failed:", err);
      });
      
    } catch (err) {
      console.error("Fatal error booting Next.js:", err);
      await stopNextProcess();
      
      const logSnippet = nextjsLog ? nextjsLog.slice(-1500) : "No Next.js logs captured.";
      const response = dialog.showMessageBoxSync({
        type: 'error',
        title: 'Startup Error (Database or Server)',
        message: `MBM Quarry ERP failed to start. This might be due to a corrupted database or a failed update.\n\nError details:\n${err.message}\n\nNext.js Logs:\n${logSnippet}\n\nWould you like to automatically restore your database from the most recent backup, or Factory Reset the local database to the pristine state (you can sync from cloud after)?`,
        buttons: ['Attempt Automatic Recovery', 'Factory Reset (Wipe & Re-seed)', 'Quit'],
        defaultId: 0,
        cancelId: 2
      });

      if (response === 0) {
        // Attempt recovery
        try {
          const documentsPath = app.getPath('documents');
          const backupDir = path.join(documentsPath, 'MBM-Backups');
          const userDataPath = app.getPath("userData");
          const dbPath = path.join(userDataPath, "quarry.db");

          if (fs.existsSync(backupDir)) {
            const files = fs.readdirSync(backupDir)
              .filter(f => f.startsWith('MBM_Backup_') && f.endsWith('.sqlite'))
              .map(f => ({ name: f, path: path.join(backupDir, f), stat: fs.statSync(path.join(backupDir, f)) }))
              .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);

            if (files.length > 0) {
              const latestBackup = files[0];
              console.log(`Restoring database from: ${latestBackup.path}`);
              fs.copyFileSync(latestBackup.path, dbPath);
              dialog.showMessageBoxSync({
                type: 'info',
                title: 'Recovery Successful',
                message: `Successfully restored database from ${latestBackup.name}. The application will now restart.`
              });
              await stopNextProcess();
              app.relaunch();
              app.exit(0);
              return;
            } else {
              dialog.showErrorBox("Recovery Failed", "No backups found in the MBM-Backups folder.");
            }
          } else {
            dialog.showErrorBox("Recovery Failed", "Backup folder does not exist.");
          }
        } catch (recoveryErr) {
          console.error("Recovery failed:", recoveryErr);
          dialog.showErrorBox("Recovery Failed", `Could not restore database:\n${recoveryErr.message}`);
        }
      } else if (response === 1) {
        // Factory Reset — P2.2: No bundled local.db; wipe quarry.db so
        // initializeDatabase() recreates a clean schema-migrated DB on relaunch.
        try {
          console.log("Factory resetting database...");
          const userDataPath = app.getPath("userData");
          const dbPath = path.join(userDataPath, "quarry.db");
          
          // Two-step confirmation
          const confirm = dialog.showMessageBoxSync({
            type: 'warning',
            title: 'Confirm Factory Reset',
            message: 'This will permanently delete ALL local data and create a fresh empty database.\n\nAre you absolutely sure?',
            buttons: ['Cancel', 'Yes, Reset Everything'],
            defaultId: 0
          });
          if (confirm !== 1) return;

          // Attempt backup before wiping
          const backupDir = path.join(app.getPath('documents'), 'MBM-Backups');
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const preResetDir = path.join(backupDir, `pre-factory-reset-${timestamp}`);
          try {
            if (!fs.existsSync(preResetDir)) fs.mkdirSync(preResetDir, { recursive: true });
            for (const f of ['quarry.db', 'quarry.db-wal', 'quarry.db-shm']) {
              const src = path.join(userDataPath, f);
              if (fs.existsSync(src)) fs.copyFileSync(src, path.join(preResetDir, f));
            }
            console.log("Pre-factory-reset backup saved to", preResetDir);
          } catch (backupErr) {
            console.error("Pre-reset backup failed (continuing anyway):", backupErr);
          }

          // Wipe DB files
          for (const f of ['quarry.db', 'quarry.db-wal', 'quarry.db-shm']) {
            const p = path.join(userDataPath, f);
            if (fs.existsSync(p)) fs.unlinkSync(p);
          }
          
          dialog.showMessageBoxSync({
            type: 'info',
            title: 'Factory Reset Successful',
            message: `Successfully reset the local database. The application will now restart.\nA backup was saved to:\n${preResetDir}`
          });
          await stopNextProcess();
          app.relaunch();
          app.exit(0);
          return;
        } catch (resetErr) {
          console.error("Factory Reset failed:", resetErr);
          dialog.showErrorBox("Factory Reset Failed", `Could not reset database:\n${resetErr.message}`);
        }
      }
      
      app.quit();
    }
  } else {
    // Development mode
    console.log("Running in development mode (v2)");
    try {
      // In dev mode, we expect `npm run dev` to be running concurrently on port 3005
      const devPort = process.env.ELECTRON_DEV_PORT || "3005";
      const url = `http://localhost:${devPort}`;
      updateSplashStatus("CONNECTING TO DEV SERVER...");
      console.log(`Waiting for Dev Server to be reachable at ${url}...`);
      await waitForServer(url);
      updateSplashStatus("SYSTEM READY. LOADING UI...");
      console.log(`Dev Server is ready. Loading window.`);
      mainWindow.loadURL(url);
      mainWindow.webContents.openDevTools();
    } catch (err) {
      console.error("Fatal error booting Next.js Dev Server:", err);
      dialog.showErrorBox("Startup Error", `Failed to connect to dev server:\n${err.message}`);
      app.quit();
    }
  }
}

// Guarantee single instance
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  // P2.2: Focus existing window when a second instance is launched
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    } else if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.focus();
    }
  });

  app.on("ready", () => {
    // Setup electron-log
    const log = require('electron-log');
    log.transports.file.resolvePathFn = () => path.join(app.getPath('userData'), 'logs', 'main.log');
    Object.assign(console, log.functions);

    console.log("=======================================");
    console.log("STARTING MBM ERP");
    console.log(`App Version: ${app.getVersion()}`);
    console.log(`Packaged: ${app.isPackaged}`);
    console.log(`Platform: ${process.platform}`);
    try {
      console.log(`Feed URL: ${autoUpdater.getFeedURL() || 'Not set until check'}`);
      console.log(`Update Channel: ${autoUpdater.channel || 'latest'}`);
    } catch (e) {}
    console.log("=======================================");
    
    // performDatabaseBackup is now globally defined below

    const ensureDailyBackup = async () => {
      try {
        const documentsPath = app.getPath('documents');
        const backupDir = path.join(documentsPath, 'MBM-Backups');
        if (!fs.existsSync(backupDir)) return;
        
        const todayStr = new Date().toISOString().split('T')[0];
        const files = fs.readdirSync(backupDir);
        const hasTodayBackup = files.some(f => f.startsWith(`MBM_Backup_daily_${todayStr}`));
        
        if (!hasTodayBackup) {
          console.log('No daily backup found. Creating one...');
          await performDatabaseBackup('daily');
        }
      } catch (err) {}
    };

    const performStartupHealthCheck = () => {
      try {
        const userDataPath = app.getPath("userData");
        const documentsPath = app.getPath('documents');
        const backupDir = path.join(documentsPath, 'MBM-Backups');

        // Check Critical Runtime Files — P2.2: removed standalone/prisma/local.db; added Prisma .node engine check
        const criticalFiles = [
          path.join(__dirname, "preload.js"),
          path.join(process.resourcesPath, "standalone", "server.js")
        ];

        for (const file of criticalFiles) {
          if (!fs.existsSync(file)) {
            dialog.showErrorBox("Corrupted Installation", `A critical application file is missing:\n${file}\n\nPlease reinstall MBM Quarry ERP.`);
            app.exit(1);
          }
        }
        const prismaDir = path.join(process.resourcesPath, "standalone", "node_modules", ".prisma");
        if (!findPrismaEngineBinary(prismaDir)) {
          dialog.showErrorBox("Corrupted Installation", `Prisma database engine binary (.node) is missing under:\n${prismaDir}\n\nPlease reinstall MBM Quarry ERP.`);
          app.exit(1);
        }

        // Check if we can write to userData
        const testFile = path.join(userDataPath, '.healthcheck');
        fs.writeFileSync(testFile, 'ok');
        fs.unlinkSync(testFile);

        // Check backup dir if it exists
        if (fs.existsSync(backupDir)) {
          const testBackupFile = path.join(backupDir, '.healthcheck');
          fs.writeFileSync(testBackupFile, 'ok');
          fs.unlinkSync(testBackupFile);
        }
        console.log("Health check passed: Write permissions OK.");
      } catch (err) {
        console.error("Health check failed:", err);
        dialog.showErrorBox("Permission Error", "MBM Quarry ERP does not have permission to write to its data folders. Please check your antivirus or run as administrator.");
      }
    };

    if (app.isPackaged) {
      performStartupHealthCheck();
      ensureDailyBackup();
    }

    createWindow();
    
    // Event listeners for forwarding to the React UI are already registered
    // at module scope (lines 96-119). Do NOT add duplicate listeners here.
  });

  // Global backup function
  global.performDatabaseBackup = async (prefix = 'manual') => {
    try {
      const documentsPath = app.getPath('documents');
      const backupDir = path.join(documentsPath, 'MBM-Backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }

      const userDataPath = app.getPath("userData");
      const dbPath = path.join(userDataPath, "quarry.db");

      if (!fs.existsSync(dbPath)) return false;

      // FULL66: the server produces a consistent transaction-boundary snapshot
      // (VACUUM INTO) instead of a raw byte copy of the live database, which
      // could tear or corrupt when writes coincided. Failure is loud (false),
      // never a silent possibly-torn backup. The server enforces the boot
      // credential, the fixed backup directory and no-overwrite.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5 * 60 * 1000);
      let backupPath;
      try {
        const res = await fetch(`http://localhost:${serverPort}/api/database/backup-snapshot`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-mbm-backup-token': backupBootToken || '' },
          body: JSON.stringify({ prefix }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data || data.success !== true || typeof data.filename !== 'string') {
          console.error(`Backup snapshot refused (${res.status}): ${data && data.message ? data.message : 'unknown'}`);
          return false;
        }
        if (!/^MBM_Backup_[a-z0-9.-]+_\d{4}-\d{2}-\d{2}T[0-9-]+Z\.sqlite$/.test(data.filename)) {
          console.error('Backup snapshot returned an unexpected filename; refusing.');
          return false;
        }
        backupPath = path.join(backupDir, data.filename);
      } finally {
        clearTimeout(timeout);
      }
      console.log(`Successfully created backup: ${backupPath}`);
      
      const files = fs.readdirSync(backupDir)
        .filter(f => f.startsWith('MBM_Backup_') && f.endsWith('.sqlite'))
        .map(f => ({ name: f, path: path.join(backupDir, f), stat: fs.statSync(path.join(backupDir, f)) }))
        .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
        
      if (files.length > 30) {
        const toDelete = files.slice(30);
        toDelete.forEach(f => fs.unlinkSync(f.path));
      }
      return backupPath;
    } catch (err) {
      console.error(`Failed to create ${prefix} backup:`, err);
      return false;
    }
  };

  const performDatabaseBackup = global.performDatabaseBackup;

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
  
  // Cleanup child process cleanly on exit or relaunch (P2.2) — with Windows taskkill /T /F fallback
  async function stopNextProcess() {
    const proc = nextProcess;
    if (!proc || proc.killed || proc.exitCode !== null) {
      nextProcess = null;
      return;
    }
    nextProcess = null;
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      proc.once("exit", finish);
      try {
        proc.kill("SIGTERM");
      } catch {}
      const timer = setTimeout(() => {
        if (process.platform === "win32" && proc.pid) {
          try {
            const killer = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], {
              windowsHide: true,
            });
            killer.once("exit", finish);
            killer.once("error", finish);
            return;
          } catch {}
        }
        try {
          proc.kill("SIGKILL");
        } catch {}
        finish();
      }, 3000);
    });
  }

  function isTrustedLocalSender(event) {
    try {
      const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
      const parsed = new URL(senderUrl);
      const activePort = String(serverPort || process.env.ELECTRON_DEV_PORT || "3005");
      return (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") && parsed.port === activePort;
    } catch {
      return false;
    }
  }

  ipcMain.handle("get-setup-boot-token", async (event) => {
    if (!isTrustedLocalSender(event)) return { ok: false, token: null };
    try {
      const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || "";
      if (new URL(senderUrl).pathname !== "/setup") {
        return { ok: false, token: null };
      }
      return { ok: true, token: global.__mbmSetupBootToken || null };
    } catch {
      return { ok: false, token: null };
    }
  });

  ipcMain.handle("get-sync-credential-status", async (event) => {
    if (!isTrustedLocalSender(event)) {
      return { configured: false, encryptionAvailable: false, usernameHint: null };
    }
    const creds = readSyncCredentials();
    const user = creds.MBM_SYNC_USERNAME || "";
    const hint = user ? `${user.slice(0, 3)}***${user.includes("@") ? user.slice(user.indexOf("@")) : ""}` : null;
    return {
      configured: Boolean(creds.MBM_SYNC_USERNAME && creds.MBM_SYNC_PASSWORD && creds.MBM_SYNC_USER_ID),
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
      usernameHint: hint,
    };
  });

  ipcMain.handle("save-sync-credentials", async (event, payload) => {
    if (!isTrustedLocalSender(event)) {
      return { success: false, message: "Untrusted caller origin." };
    }
    try {
      const activePort = String(serverPort || process.env.ELECTRON_DEV_PORT || "3005");
      const authRes = await fetch(`http://127.0.0.1:${activePort}/api/sync/authorize-dpapi`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          bootToken: payload?.bootToken ?? null,
          sessionToken: payload?.sessionToken ?? null,
        }),
      });
      const authJson = await authRes.json().catch(() => ({}));
      if (!authRes.ok || !authJson?.authorized) {
        return { success: false, message: authJson?.message || "Authorization refused." };
      }
      writeSyncCredentials(payload?.credentials || {});
      return { success: true, relaunchRequired: true };
    } catch (err) {
      return { success: false, message: err?.message || "Failed to encrypt sync credentials." };
    }
  });

  ipcMain.handle("relaunch-app", async (event) => {
    if (!isTrustedLocalSender(event)) return { success: false };
    await stopNextProcess();
    app.relaunch();
    app.exit(0);
    return { success: true };
  });

  app.on("will-quit", (e) => {
    if (nextProcess && !nextProcess.killed && nextProcess.exitCode === null) {
      e.preventDefault();
      console.log("Stopping Next.js child process gracefully...");
      stopNextProcess().finally(() => app.exit(0));
    }
  });
}
