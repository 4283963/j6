import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as fs from 'fs';
import * as https from 'https';
import * as http from 'http';
import type { BleDevice, ConnectionStatus, FirmwareProgress, LogEntry } from './types';
import type { CloudFirmwareInfo, CloudFirmwareResponse, DownloadProgress } from './types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let bleManager: any = null;
let bleModule: any = null;
let initError: string | null = null;
let isBleAvailable = false;
let isDownloading = false;
let downloadAbortController: AbortController | null = null;

const CDN_BASE_URL = 'https://cdn.your-company.com/firmware';
const FIRMWARE_MANIFEST_PATH = '/manifest.json';
const TEMP_DIR = path.join(app.getPath('temp'), 'ble-firmware-updates');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'BLE Firmware Flasher',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.once('did-finish-load', () => {
    if (initError) {
      sendSystemLog('error', `BLE initialization failed: ${initError}`);
      mainWindow?.webContents.send('ble:init-error', initError);
    } else if (!isBleAvailable) {
      sendSystemLog('warn', 'Bluetooth hardware not available or permission denied');
      mainWindow?.webContents.send('ble:unavailable');
    }
  });
}

function sendSystemLog(level: 'info' | 'warn' | 'error' | 'debug', message: string) {
  const log: LogEntry = {
    timestamp: Date.now(),
    level,
    source: 'system',
    message
  };
  mainWindow?.webContents.send('log:entry', log);
}

function loadNobleModule(): boolean {
  try {
    sendSystemLog('info', 'Loading BLE module @abandonware/noble...');
    
    const modulePath = require.resolve('@abandonware/noble');
    sendSystemLog('debug', `Module path: ${modulePath}`);
    
    bleModule = require('@abandonware/noble');
    sendSystemLog('info', 'BLE module loaded successfully');
    
    return true;
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    
    if (error.code === 'MODULE_NOT_FOUND') {
      initError = 'BLE module not found. Please run `npm install` to install dependencies.';
    } else if (errorMessage.includes('NODE_MODULE_VERSION')) {
      initError = `Native module version mismatch. Please run \`npm run rebuild\` to recompile. Error: ${errorMessage}`;
    } else if (errorMessage.includes('Could not load the bindings file')) {
      initError = `BLE native bindings not compiled. Please run \`npm run rebuild\`. Error: ${errorMessage}`;
    } else if (errorMessage.includes('Permission denied') || errorMessage.includes('Operation not permitted')) {
      initError = `Bluetooth permission denied. Please grant Bluetooth access in system settings. Error: ${errorMessage}`;
    } else {
      initError = `Failed to load BLE module: ${errorMessage}`;
    }
    
    sendSystemLog('error', initError);
    console.error('[BLE] Module load error:', error);
    
    return false;
  }
}

function checkBluetoothHardware(): boolean {
  if (!bleModule) {
    return false;
  }

  try {
    const state = bleModule.state;
    sendSystemLog('info', `Bluetooth adapter state: ${state}`);
    
    if (state === 'poweredOff') {
      sendSystemLog('warn', 'Bluetooth adapter is powered off. Please turn on Bluetooth.');
      return true;
    } else if (state === 'unauthorized') {
      sendSystemLog('error', 'Bluetooth permission not authorized. Please grant access in system settings.');
      return false;
    } else if (state === 'unsupported') {
      sendSystemLog('error', 'Bluetooth LE is not supported on this hardware.');
      return false;
    } else if (state === 'unknown') {
      sendSystemLog('warn', 'Bluetooth adapter state is unknown. The adapter may still be initializing.');
      return true;
    }
    
    return state === 'poweredOn' || state === 'resetting';
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    sendSystemLog('error', `Error checking Bluetooth hardware: ${errorMessage}`);
    return false;
  }
}

async function initializeBleManager(): Promise<boolean> {
  if (!bleModule) {
    return false;
  }

  try {
    const { BleManager } = await import('./bleManager');
    
    bleManager = new BleManager(
      (device: BleDevice) => {
        mainWindow?.webContents.send('ble:device-discovered', device);
      },
      (status: ConnectionStatus) => {
        mainWindow?.webContents.send('ble:connection-changed', status);
      },
      (log: LogEntry) => {
        mainWindow?.webContents.send('log:entry', log);
      },
      (progress: FirmwareProgress) => {
        mainWindow?.webContents.send('firmware:progress', progress);
      }
    );
    
    sendSystemLog('info', 'BLE manager initialized successfully');
    return true;
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    initError = `Failed to initialize BLE manager: ${errorMessage}`;
    sendSystemLog('error', initError);
    console.error('[BLE] Manager init error:', error);
    return false;
  }
}

async function bootstrap() {
  sendSystemLog('info', 'Starting BLE Firmware Flasher...');
  sendSystemLog('info', `Platform: ${process.platform} ${process.arch}`);
  sendSystemLog('info', `Electron: ${process.versions.electron}, Node: ${process.versions.node}`);

  const moduleLoaded = loadNobleModule();
  
  if (!moduleLoaded) {
    isBleAvailable = false;
    createWindow();
    return;
  }

  isBleAvailable = checkBluetoothHardware();
  await initializeBleManager();
  
  createWindow();

  if (bleModule && isBleAvailable) {
    bleModule.on('stateChange', (state: string) => {
      sendSystemLog('info', `Bluetooth adapter state changed: ${state}`);
      
      if (state === 'poweredOn') {
        isBleAvailable = true;
        mainWindow?.webContents.send('ble:available');
      } else if (state === 'poweredOff') {
        isBleAvailable = false;
        mainWindow?.webContents.send('ble:powered-off');
      } else if (state === 'unauthorized') {
        isBleAvailable = false;
        mainWindow?.webContents.send('ble:unauthorized');
      }
      
      mainWindow?.webContents.send('ble:state-changed', state);
    });
  }
}

process.on('uncaughtException', (error) => {
  console.error('[FATAL] Uncaught exception:', error);
  sendSystemLog('error', `Uncaught exception: ${error.message}`);
  
  dialog.showErrorBox(
    'Fatal Error',
    `An unexpected error occurred:\n\n${error.message}\n\nThe application will now exit.`
  );
  
  app.quit();
});

process.on('unhandledRejection', (reason: any) => {
  const message = reason?.message || String(reason);
  console.error('[FATAL] Unhandled rejection:', reason);
  sendSystemLog('error', `Unhandled rejection: ${message}`);
});

app.whenReady().then(bootstrap);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('window-all-closed', () => {
  if (bleManager) {
    try {
      bleManager.cleanup();
    } catch (e) {
      console.error('[BLE] Error during cleanup:', e);
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('ble:start-scan', async (_event, serviceUuids: string[]) => {
  if (initError) {
    return { success: false, error: initError };
  }
  
  if (!isBleAvailable) {
    return { 
      success: false, 
      error: 'Bluetooth is not available. Please check adapter and permissions.' 
    };
  }
  
  if (bleManager) {
    bleManager.startScan(serviceUuids);
    return { success: true };
  }
  return { success: false, error: 'BLE manager not initialized' };
});

ipcMain.handle('ble:stop-scan', async () => {
  if (bleManager) {
    bleManager.stopScan();
    return { success: true };
  }
  return { success: false, error: 'BLE manager not initialized' };
});

ipcMain.handle('ble:get-devices', async () => {
  if (initError) {
    return { success: false, error: initError, devices: [] };
  }
  
  if (bleManager) {
    return { success: true, devices: bleManager.getDevices() };
  }
  return { success: false, error: 'BLE manager not initialized', devices: [] };
});

ipcMain.handle('ble:connect', async (_event, deviceId: string) => {
  if (initError) {
    return { success: false, error: initError };
  }
  
  if (!isBleAvailable) {
    return { success: false, error: 'Bluetooth is not available' };
  }
  
  if (bleManager) {
    const success = await bleManager.connect(deviceId);
    return { success };
  }
  return { success: false, error: 'BLE manager not initialized' };
});

ipcMain.handle('ble:disconnect', async () => {
  if (bleManager) {
    await bleManager.disconnect();
    return { success: true };
  }
  return { success: false, error: 'BLE manager not initialized' };
});

ipcMain.handle('ble:is-connected', async () => {
  if (bleManager) {
    return { connected: bleManager.isConnected() };
  }
  return { connected: false };
});

ipcMain.handle('ble:get-status', async () => {
  return {
    available: isBleAvailable,
    initialized: !!bleManager,
    error: initError,
    state: bleModule?.state || 'unknown'
  };
});

ipcMain.handle('firmware:select-file', async () => {
  if (!mainWindow) {
    return { success: false, error: 'No main window' };
  }

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Firmware File',
    filters: [
      { name: 'Binary Files', extensions: ['bin', 'hex', 'elf'] },
      { name: 'All Files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { success: false, canceled: true };
  }

  const filePath = result.filePaths[0];
  try {
    const stats = fs.statSync(filePath);
    const fileData = fs.readFileSync(filePath);
    
    return {
      success: true,
      filePath,
      fileName: path.basename(filePath),
      fileSize: stats.size,
      fileData: Array.from(fileData)
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { success: false, error: errorMessage };
  }
});

ipcMain.handle('firmware:flash', async (_event, fileData: number[]) => {
  if (initError) {
    return { success: false, error: initError };
  }
  
  if (!bleManager) {
    return { success: false, error: 'BLE manager not initialized' };
  }

  if (!bleManager.isConnected()) {
    return { success: false, error: 'Not connected to device' };
  }

  const firmwareBuffer = Buffer.from(fileData);
  const success = await bleManager.flashFirmware(firmwareBuffer);
  return { success };
});

ipcMain.handle('firmware:abort', async () => {
  if (bleManager) {
    bleManager.abortFlash();
    return { success: true };
  }
  return { success: false, error: 'BLE manager not initialized' };
});

function ensureTempDir(): void {
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }
}

function getManifestUrl(hardwareModel: string): string {
  return `${CDN_BASE_URL}/${hardwareModel}${FIRMWARE_MANIFEST_PATH}`;
}

function makeHttpRequest<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    
    const req = client.get(url, {
      headers: {
        'User-Agent': `BLE-Firmware-Flasher/${app.getVersion()}`,
        'Accept': 'application/json'
      },
      timeout: 10000
    }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        const redirectUrl = res.headers.location;
        if (redirectUrl) {
          makeHttpRequest<T>(redirectUrl).then(resolve).catch(reject);
          return;
        }
      }

      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage || 'Request failed'}`));
        return;
      }

      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data) as T);
        } catch (e) {
          reject(new Error('Invalid JSON response'));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

function downloadFirmware(
  firmwareInfo: CloudFirmwareInfo,
  onProgress: (progress: DownloadProgress) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    ensureTempDir();
    
    const outputPath = path.join(TEMP_DIR, firmwareInfo.fileName);
    const fileStream = fs.createWriteStream(outputPath);
    
    downloadAbortController = new AbortController();
    isDownloading = true;
    
    onProgress({
      phase: 'downloading',
      percentage: 0,
      bytesDownloaded: 0,
      totalBytes: firmwareInfo.fileSize,
      message: 'Starting download...'
    });

    let bytesDownloaded = 0;
    let startTime = Date.now();
    const client = firmwareInfo.downloadUrl.startsWith('https') ? https : http;

    const req = client.get(firmwareInfo.downloadUrl, {
      headers: {
        'User-Agent': `BLE-Firmware-Flasher/${app.getVersion()}`
      },
      timeout: 30000
    }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        const redirectUrl = res.headers.location;
        if (redirectUrl) {
          fileStream.close();
          downloadFirmware({ ...firmwareInfo, downloadUrl: redirectUrl }, onProgress)
            .then(resolve)
            .catch(reject);
          return;
        }
      }

      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        fileStream.close();
        fs.unlink(outputPath, () => {});
        reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage || 'Download failed'}`));
        return;
      }

      const totalBytes = parseInt(res.headers['content-length'] || String(firmwareInfo.fileSize), 10);
      
      res.on('data', (chunk) => {
        bytesDownloaded += chunk.length;
        const percentage = Math.min(100, Math.round((bytesDownloaded / totalBytes) * 100));
        const elapsed = (Date.now() - startTime) / 1000;
        const speed = elapsed > 0 ? bytesDownloaded / elapsed : 0;
        const speedStr = speed > 1024 * 1024 
          ? `${(speed / (1024 * 1024)).toFixed(1)} MB/s`
          : speed > 1024 
            ? `${(speed / 1024).toFixed(1)} KB/s`
            : `${speed.toFixed(0)} B/s`;

        onProgress({
          phase: 'downloading',
          percentage,
          bytesDownloaded,
          totalBytes,
          speed: speedStr,
          message: `Downloading... ${speedStr}`
        });
      });

      res.pipe(fileStream);

      fileStream.on('finish', () => {
        fileStream.close();
        
        onProgress({
          phase: 'completed',
          percentage: 100,
          bytesDownloaded,
          totalBytes,
          message: 'Download completed'
        });

        sendSystemLog('info', `Firmware downloaded: ${firmwareInfo.fileName} (${bytesDownloaded} bytes)`);
        isDownloading = false;
        downloadAbortController = null;
        resolve(outputPath);
      });

      fileStream.on('error', (err) => {
        fileStream.close();
        fs.unlink(outputPath, () => {});
        isDownloading = false;
        downloadAbortController = null;
        reject(err);
      });
    });

    downloadAbortController.signal.addEventListener('abort', () => {
      req.destroy(new Error('Download aborted by user'));
      fileStream.close();
      fs.unlink(outputPath, () => {});
      isDownloading = false;
      reject(new Error('Download aborted'));
    });

    req.on('timeout', () => {
      req.destroy(new Error('Download timeout'));
      fileStream.close();
      fs.unlink(outputPath, () => {});
      isDownloading = false;
      downloadAbortController = null;
      reject(new Error('Download timeout'));
    });

    req.on('error', (err) => {
      fileStream.close();
      fs.unlink(outputPath, () => {});
      isDownloading = false;
      downloadAbortController = null;
      reject(err);
    });
  });
}

function compareVersions(current: string, latest: string): boolean {
  const currentParts = current.replace(/[^0-9.]/g, '').split('.').map(Number);
  const latestParts = latest.replace(/[^0-9.]/g, '').split('.').map(Number);
  
  for (let i = 0; i < Math.max(currentParts.length, latestParts.length); i++) {
    const currentPart = currentParts[i] || 0;
    const latestPart = latestParts[i] || 0;
    
    if (latestPart > currentPart) return true;
    if (latestPart < currentPart) return false;
  }
  
  return false;
}

ipcMain.handle('cloud:check-update', async (_event, hardwareModel: string, currentVersion: string) => {
  try {
    sendSystemLog('info', `Checking for firmware updates for ${hardwareModel}...`);
    
    const manifestUrl = getManifestUrl(hardwareModel);
    sendSystemLog('debug', `Fetching manifest from: ${manifestUrl}`);
    
    const manifest = await makeHttpRequest<any>(manifestUrl);
    
    if (!manifest.versions || !Array.isArray(manifest.versions) || manifest.versions.length === 0) {
      return {
        success: true,
        hasUpdate: false,
        message: 'No firmware versions available'
      };
    }
    
    const latestVersion = manifest.versions[0] as CloudFirmwareInfo;
    const hasUpdate = compareVersions(currentVersion, latestVersion.version);
    
    sendSystemLog('info', 
      hasUpdate 
        ? `New firmware available: v${latestVersion.version} (current: v${currentVersion})`
        : `Firmware is up to date (v${currentVersion})`
    );
    
    return {
      success: true,
      hasUpdate,
      latestVersion: hasUpdate ? latestVersion : undefined,
      currentVersion
    };
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    sendSystemLog('error', `Failed to check for updates: ${errorMessage}`);
    
    return {
      success: false,
      hasUpdate: false,
      message: `Update check failed: ${errorMessage}`
    };
  }
});

ipcMain.handle('cloud:download-firmware', async (event, firmwareInfo: CloudFirmwareInfo) => {
  if (isDownloading) {
    return { success: false, error: 'Another download is already in progress' };
  }

  try {
    sendSystemLog('info', `Downloading firmware v${firmwareInfo.version}...`);
    
    const onProgress = (progress: DownloadProgress) => {
      event.sender.send('cloud:download-progress', progress);
    };
    
    const filePath = await downloadFirmware(firmwareInfo, onProgress);
    const fileData = fs.readFileSync(filePath);
    
    return {
      success: true,
      filePath,
      fileName: firmwareInfo.fileName,
      fileSize: fileData.length,
      fileData: Array.from(fileData)
    };
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    sendSystemLog('error', `Firmware download failed: ${errorMessage}`);
    
    event.sender.send('cloud:download-progress', {
      phase: 'error',
      percentage: 0,
      bytesDownloaded: 0,
      totalBytes: firmwareInfo.fileSize,
      message: `Download failed: ${errorMessage}`
    });
    
    return {
      success: false,
      error: errorMessage
    };
  }
});

ipcMain.handle('cloud:abort-download', async () => {
  if (downloadAbortController) {
    downloadAbortController.abort();
    return { success: true };
  }
  return { success: false, error: 'No download in progress' };
});

ipcMain.handle('cloud:download-and-flash', async (event, firmwareInfo: CloudFirmwareInfo) => {
  if (isDownloading) {
    return { success: false, error: 'Another download is already in progress' };
  }

  if (!bleManager || !bleManager.isConnected()) {
    return { success: false, error: 'Not connected to device' };
  }

  try {
    sendSystemLog('info', `Starting OTA update to v${firmwareInfo.version}...`);
    
    const onProgress = (progress: DownloadProgress) => {
      event.sender.send('cloud:download-progress', progress);
    };
    
    const filePath = await downloadFirmware(firmwareInfo, onProgress);
    const fileData = fs.readFileSync(filePath);
    
    sendSystemLog('info', 'Firmware downloaded, starting flash...');
    
    const flashSuccess = await bleManager.flashFirmware(fileData);
    
    fs.unlink(filePath, () => {});
    
    return { success: flashSuccess };
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    sendSystemLog('error', `OTA update failed: ${errorMessage}`);
    return { success: false, error: errorMessage };
  }
});
