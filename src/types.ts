export interface BleDevice {
  id: string;
  name: string;
  address: string;
  rssi: number;
  serviceUuids: string[];
}

export interface ConnectionStatus {
  connected: boolean;
  deviceId?: string;
  deviceName?: string;
}

export interface FirmwareProgress {
  phase: 'idle' | 'preparing' | 'writing' | 'verifying' | 'completed' | 'error';
  percentage: number;
  bytesWritten: number;
  totalBytes: number;
  message?: string;
}

export interface LogEntry {
  timestamp: number;
  level: 'info' | 'warn' | 'error' | 'debug';
  source: 'ble' | 'xmodem' | 'system';
  message: string;
}

export interface SelectedFirmware {
  filePath: string;
  fileName: string;
  fileSize: number;
  fileData: number[];
}

export interface CloudFirmwareInfo {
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

export interface CloudFirmwareResponse {
  success: boolean;
  hasUpdate: boolean;
  latestVersion?: CloudFirmwareInfo;
  currentVersion?: string;
  message?: string;
}

export interface DownloadProgress {
  phase: 'checking' | 'downloading' | 'completed' | 'error';
  percentage: number;
  bytesDownloaded: number;
  totalBytes: number;
  speed?: string;
  message?: string;
}
