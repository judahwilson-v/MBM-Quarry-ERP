const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..');
const packageJsonPath = path.join(projectRoot, 'package.json');

function validateBuild() {
  console.log('[Build Validator] Checking required files for packaging...');
  
  if (!fs.existsSync(packageJsonPath)) {
    throw new Error('package.json not found in project root!');
  }

  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const buildConfig = pkg.build;
  
  if (!buildConfig) {
    console.warn('[Build Validator] No "build" configuration found in package.json.');
    return;
  }

  let missingFiles = [];
  let forbiddenResources = [];

  // Check files array
  if (buildConfig.files && Array.isArray(buildConfig.files)) {
    for (const filePattern of buildConfig.files) {
      if (!filePattern.includes('*')) {
        const filePath = path.join(projectRoot, filePattern);
        if (!fs.existsSync(filePath)) {
          missingFiles.push(`Required build file missing: ${filePattern}`);
        }
      }
    }
  }

  // Check extraResources — and REJECT forbidden items (P2.1)
  const FORBIDDEN_RESOURCES = ['prisma/local.db', '.env.production', 'local.db', 'production.env'];
  
  if (buildConfig.extraResources && Array.isArray(buildConfig.extraResources)) {
    for (const resource of buildConfig.extraResources) {
      const from = typeof resource === 'string' ? resource : resource.from;
      if (!from) continue;

      // P2.1: Fail build if forbidden resources appear
      for (const forbidden of FORBIDDEN_RESOURCES) {
        if (from.includes(forbidden)) {
          forbiddenResources.push(`FORBIDDEN extraResource detected: "${from}" — must not ship bundled databases or credential files`);
        }
      }

      if (!from.includes('*')) {
        const filePath = path.join(projectRoot, from);
        if (!fs.existsSync(filePath)) {
          missingFiles.push(`Required extraResource missing: ${from}`);
        }
      }
    }
  }

  // Also check .next/standalone and any release unpacked output directory for leaked files
  const scanRoots = [
    path.join(projectRoot, '.next', 'standalone'),
    path.join(projectRoot, 'release-v2', 'win-unpacked', 'resources'),
  ];
  for (const scanDir of scanRoots) {
    if (fs.existsSync(scanDir)) {
      const leakedFiles = findForbiddenFilesRecursive(scanDir);
      for (const leaked of leakedFiles) {
        forbiddenResources.push(`FORBIDDEN file found in build output: ${leaked}`);
      }
    }
  }

  if (forbiddenResources.length > 0) {
    console.error('\n🚫 BUILD SECURITY VIOLATION 🚫');
    forbiddenResources.forEach(err => console.error(` - ${err}`));
    console.error('\nInstallers must NEVER ship pre-populated databases or credential .env files.');
    process.exit(1);
  }

  if (missingFiles.length > 0) {
    console.error('\n❌ BUILD VALIDATION FAILED ❌');
    missingFiles.forEach(err => console.error(` - ${err}`));
    console.error('\nPlease ensure all required files are generated before packaging.');
    process.exit(1);
  } else {
    console.log('[Build Validator] All critical files are present. Build is safe to proceed. ✅');
  }
}

function isForbiddenBuildFile(name) {
  if (name === '.env.example') return false;
  return (
    /^\.env(\..+)?$/i.test(name) ||
    name === 'production.env' ||
    name === 'sync-credentials.enc' ||
    /\.(db|sqlite|sqlite3)(-wal|-shm)?$/i.test(name)
  );
}

function findForbiddenFilesRecursive(dir) {
  const results = [];
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...findForbiddenFilesRecursive(full));
      } else if (isForbiddenBuildFile(entry.name)) {
        results.push(full);
      }
    }
  } catch (e) {}
  return results;
}

validateBuild();
