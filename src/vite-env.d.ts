/// <reference types="vite/client" />

interface BleStatus {
  available: boolean;
  initialized: boolean;
  error: string | null;
  state: string;
}

interface BleApi {
  startScan: (serviceUuids?: string[]) => Promise<{ success: boolean; error?: string }>;
  stopScan: () => Promise<{ success: boolean; error?: string }>;
  getDevices: () => Promise<{ success: boolean; devices: BleDevice[]; error?: string }>;
  connect: (deviceId: string) => Promise<{ success: boolean; error?: string }>;
  disconnect: () => Promise<{ success: boolean; error?: string }>;
  isConnected: () => Promise<{ connected: boolean }>;
  getStatus: () => Promise<BleStatus>;
  onDeviceDiscovered: (callback: (device: BleDevice) => void) => () => void;
  onConnectionChanged: (callback: (status: ConnectionStatus) => void) => () => void;
  onInitError: (callback: (error: string) => void) => () => void;
  onUnavailable: (callback: () => void) => () => void;
  onAvailable: (callback: () => void) => () => void;
  onPoweredOff: (callback: () => void) => () => void;
  onUnauthorized: (callback: () => void) => () => void;
  onStateChanged: (callback: (state: string) => void) => () => void;
}

interface FirmwareApi {
  selectFile: () => Promise<{
    success: boolean;
    canceled?: boolean;
    filePath?: string;
    fileName?: string;
    fileSize?: number;
    fileData?: number[];
    error?: string;
  }>;
  flash: (fileData: number[]) => Promise<{ success: boolean; error?: string }>;
  abort: () => Promise<{ success: boolean; error?: string }>;
  onProgress: (callback: (progress: FirmwareProgress) => void) => () => void;
}

interface LogApi {
  onEntry: (callback: (log: LogEntry) => void) => () => void;
}

interface CloudFirmwareInfo {
  version: string;
  versionCode: number;
  fileName: string;
  fileSize: number;
  checksum: string;
  downloadUrl: string;
  releaseNotes: string;
  releaseDate: string;
  minHardwareVersion?: string;
  maxHardwareVersion?: string;
}

interface CloudFirmwareResponse {
  success: boolean;
  hasUpdate: boolean;
  latestVersion?: CloudFirmwareInfo;
  currentVersion?: string;
  message?: string;
}

interface DownloadProgress {
  phase: 'checking' | 'downloading' | 'completed' | 'error';
  percentage: number;
  bytesDownloaded: number;
  totalBytes: number;
  speed?: string;
  message?: string;
}

interface CloudApi {
  checkUpdate: (hardwareModel: string, currentVersion: string) => Promise<CloudFirmwareResponse>;
  downloadFirmware: (firmwareInfo: CloudFirmwareInfo) => Promise<{
    success: boolean;
    filePath?: string;
    fileName?: string;
    fileSize?: number;
    fileData?: number[];
    error?: string;
  }>;
  abortDownload: () => Promise<{ success: boolean; error?: string }>;
  downloadAndFlash: (firmwareInfo: CloudFirmwareInfo) => Promise<{ success: boolean; error?: string }>;
  onDownloadProgress: (callback: (progress: DownloadProgress) => void) => () => void;
}

interface Window {
  ble: BleApi;
  firmware: FirmwareApi;
  logs: LogApi;
  cloud: CloudApi;
}
