const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbm-next-build-'));
const buildDbPath = path.join(tempDir, 'prerender.db');

function runBin(binRelPath, args, env) {
  const result = spawnSync(process.execPath, [path.resolve(root, binRelPath), ...args], {
    cwd: root,
    env,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

try {
  const buildEnv = {
    ...process.env,
    DATABASE_URL: `file:${buildDbPath.replace(/\\/g, '/')}`,
  };

  runBin('node_modules/prisma/build/index.js', ['generate'], buildEnv);
  runBin('scripts/generate-sync-map.js', [], buildEnv);
  runBin('node_modules/next/dist/bin/next', ['build'], buildEnv);
  runBin('scripts/copy-prisma-engine.js', [], buildEnv);
} finally {
  try {
    fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Ignore transient cleanup lock
  }
}
