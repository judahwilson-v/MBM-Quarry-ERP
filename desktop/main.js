const { app, BrowserWindow, dialog, Notification, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const http = require("http");
const net = require("net");
const { autoUpdater } = require("electron-updater");
const log = require("electron-log");

// Configure autoUpdater logger
log.transports.file.level = "info";
autoUpdater.logger = log;

// Load production env file when packaged
function loadProductionEnv() {
  if (!app.isPackaged) return {};
  const envPath = path.join(process.resourcesPath, "env", "production.env");
  const envVars = {};
  try {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > 0) {
          envVars[trimmed.slice(0, eqIdx)] = trimmed.slice(eqIdx + 1);
        }
      }
    }
  } catch (e) {
    console.error("Failed to load production env:", e);
  }
  return envVars;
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

      // FULL66: per-boot machine credential for the consistent-backup endpoint.
      // Generated fresh each launch, passed only to our own child via env,
      // never persisted and never logged. MBM_BACKUP_DIR fixes the only
      // directory the server may write backups to.
      backupBootToken = require("crypto").randomBytes(32).toString("hex");
      const backupDirForServer = path.join(app.getPath('documents'), 'MBM-Backups');

      const env = {
        ...process.env,
        ...productionEnvVars,
        MBM_BACKUP_BOOT_TOKEN: backupBootToken,
        MBM_BACKUP_DIR: backupDirForServer,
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

        // Check Critical Runtime Files — P2.2: removed standalone/prisma/local.db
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
  
  // Cleanup child process on exit — P2.2: graceful shutdown with timeout
  app.on("will-quit", (e) => {
    if (nextProcess && !nextProcess.killed) {
      e.preventDefault();
      console.log("Stopping Next.js child process gracefully...");
      nextProcess.kill("SIGTERM");
      const killTimer = setTimeout(() => {
        try {
          if (nextProcess && !nextProcess.killed) {
            console.log("Force-killing Next.js child process...");
            nextProcess.kill("SIGKILL");
          }
        } catch (err) {}
        app.exit(0);
      }, 5000);
      nextProcess.once("exit", () => {
        clearTimeout(killTimer);
        console.log("Next.js child process exited cleanly.");
        app.exit(0);
      });
    }
  });
}
