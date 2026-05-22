const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const nodeModulesDir = path.join(rootDir, 'node_modules');
const packageJsonPath = path.join(rootDir, 'package.json');

function log(message) {
  const timestamp = new Date().toLocaleTimeString();
  console.log(`[${timestamp}] [rebuild] ${message}`);
}

function getElectronVersion() {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
  const devDependencies = packageJson.devDependencies || {};
  const dependencies = packageJson.dependencies || {};
  const electronVersion = devDependencies.electron || dependencies.electron;
  
  if (!electronVersion) {
    throw new Error('Electron version not found in package.json');
  }
  
  return electronVersion.replace(/^[\^~]/, '');
}

function checkNativeModules() {
  const nativeModules = ['@abandonware/noble'];
  const needRebuild = [];

  for (const moduleName of nativeModules) {
    const modulePath = path.join(nodeModulesDir, moduleName);
    if (!fs.existsSync(modulePath)) {
      needRebuild.push(moduleName);
      continue;
    }

    const buildDir = path.join(modulePath, 'build');
    const bindingFile = path.join(buildDir, 'Release', 'noble.node');
    
    if (!fs.existsSync(bindingFile)) {
      needRebuild.push(moduleName);
    }
  }

  return needRebuild;
}

function rebuildNativeModules() {
  log('Checking native modules...');
  
  const needRebuild = checkNativeModules();
  
  if (needRebuild.length === 0) {
    log('All native modules are already built, skipping rebuild.');
    return true;
  }

  log(`Need to rebuild: ${needRebuild.join(', ')}`);
  
  try {
    const electronVersion = getElectronVersion();
    log(`Electron version: ${electronVersion}`);
    
    log('Running electron-rebuild...');
    const rebuildCmd = `npx electron-rebuild --version ${electronVersion} --module-dir "${rootDir}"`;
    
    execSync(rebuildCmd, {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        ELECTRON_CACHE: path.join(process.env.HOME || '/tmp', '.electron'),
        ELECTRON_BUILDER_CACHE: path.join(process.env.HOME || '/tmp', '.electron-builder')
      }
    });
    
    log('Native modules rebuilt successfully!');
    return true;
  } catch (error) {
    log(`Error rebuilding native modules: ${error.message}`);
    log('You may need to install additional build tools:');
    log('  - macOS: xcode-select --install');
    log('  - Ubuntu/Debian: sudo apt-get install build-essential libbluetooth-dev libudev-dev');
    log('  - Windows: npm install --global windows-build-tools');
    return false;
  }
}

if (require.main === module) {
  const success = rebuildNativeModules();
  process.exit(success ? 0 : 1);
}

module.exports = {
  rebuildNativeModules,
  checkNativeModules,
  getElectronVersion
};
