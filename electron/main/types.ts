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

export const XMODEM = {
  SOH: 0x01,
  STX: 0x02,
  EOT: 0x04,
  ACK: 0x06,
  NAK: 0x15,
  CAN: 0x18,
  CRC: 0x43,
  PACKET_SIZE: 128,
  PACKET_SIZE_1K: 1024
} as const;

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

export interface FirmwareUpdateConfig {
  cdnBaseUrl: string;
  hardwareModel: string;
  currentFirmwareVersion: string;
}
