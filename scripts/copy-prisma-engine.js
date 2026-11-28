const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'node_modules', '.prisma', 'client');
const standaloneDir = path.join(__dirname, '..', '.next', 'standalone');
const destDir = path.join(standaloneDir, 'node_modules', '.prisma', 'client');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

if (fs.existsSync(srcDir)) {
  const files = fs.readdirSync(srcDir);
  let copied = 0;
  for (const file of files) {
    if (file.endsWith('.node')) {
      const srcFile = path.join(srcDir, file);
      const destFile = path.join(destDir, file);
      fs.copyFileSync(srcFile, destFile);
      console.log(`[Prisma Engine Copy] Copied ${file} to standalone build.`);
      copied++;
    }
  }
  if (copied === 0) {
    console.warn('[Prisma Engine Copy] No .node engine files found to copy.');
  }
} else {
  console.error('[Prisma Engine Copy] Source directory does not exist:', srcDir);
}

// Strip any Next.js-copied local .env* or temporary *.db* artifacts from .next/standalone
function isForbiddenStandaloneFile(name) {
  if (name === '.env.example') return false;
  return (
    /^\.env(\..+)?$/i.test(name) ||
    name === 'production.env' ||
    name === 'sync-credentials.enc' ||
    /\.(db|sqlite|sqlite3)(-wal|-shm)?$/i.test(name)
  );
}

function stripForbiddenStandaloneFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      removed += stripForbiddenStandaloneFiles(full);
    } else if (isForbiddenStandaloneFile(entry.name)) {
      fs.unlinkSync(full);
      console.log(`[Standalone Hygiene] Stripped forbidden artifact: ${full}`);
      removed++;
    }
  }
  return removed;
}

stripForbiddenStandaloneFiles(standaloneDir);
