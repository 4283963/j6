import { contextBridge, ipcRenderer } from 'electron';
import type { BleDevice, ConnectionStatus, FirmwareProgress, LogEntry, CloudFirmwareInfo, CloudFirmwareResponse, DownloadProgress } from '../main/types';

export interface BleStatus {
  available: boolean;
  initialized: boolean;
  error: string | null;
  state: string;
}

export interface BleApi {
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

export interface FirmwareApi {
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

export interface LogApi {
  onEntry: (callback: (log: LogEntry) => void) => () => void;
}

export interface CloudApi {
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

const bleApi: BleApi = {
  startScan: (serviceUuids = []) => ipcRenderer.invoke('ble:start-scan', serviceUuids),
  stopScan: () => ipcRenderer.invoke('ble:stop-scan'),
  getDevices: () => ipcRenderer.invoke('ble:get-devices'),
  connect: (deviceId) => ipcRenderer.invoke('ble:connect', deviceId),
  disconnect: () => ipcRenderer.invoke('ble:disconnect'),
  isConnected: () => ipcRenderer.invoke('ble:is-connected'),
  getStatus: () => ipcRenderer.invoke('ble:get-status'),
  onDeviceDiscovered: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, device: BleDevice) => callback(device);
    ipcRenderer.on('ble:device-discovered', handler);
    return () => ipcRenderer.removeListener('ble:device-discovered', handler);
  },
  onConnectionChanged: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, status: ConnectionStatus) => callback(status);
    ipcRenderer.on('ble:connection-changed', handler);
    return () => ipcRenderer.removeListener('ble:connection-changed', handler);
  },
  onInitError: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, error: string) => callback(error);
    ipcRenderer.on('ble:init-error', handler);
    return () => ipcRenderer.removeListener('ble:init-error', handler);
  },
  onUnavailable: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('ble:unavailable', handler);
    return () => ipcRenderer.removeListener('ble:unavailable', handler);
  },
  onAvailable: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('ble:available', handler);
    return () => ipcRenderer.removeListener('ble:available', handler);
  },
  onPoweredOff: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('ble:powered-off', handler);
    return () => ipcRenderer.removeListener('ble:powered-off', handler);
  },
  onUnauthorized: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('ble:unauthorized', handler);
    return () => ipcRenderer.removeListener('ble:unauthorized', handler);
  },
  onStateChanged: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, state: string) => callback(state);
    ipcRenderer.on('ble:state-changed', handler);
    return () => ipcRenderer.removeListener('ble:state-changed', handler);
  }
};

const firmwareApi: FirmwareApi = {
  selectFile: () => ipcRenderer.invoke('firmware:select-file'),
  flash: (fileData) => ipcRenderer.invoke('firmware:flash', fileData),
  abort: () => ipcRenderer.invoke('firmware:abort'),
  onProgress: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: FirmwareProgress) => callback(progress);
    ipcRenderer.on('firmware:progress', handler);
    return () => ipcRenderer.removeListener('firmware:progress', handler);
  }
};

const logApi: LogApi = {
  onEntry: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, log: LogEntry) => callback(log);
    ipcRenderer.on('log:entry', handler);
    return () => ipcRenderer.removeListener('log:entry', handler);
  }
};

const cloudApi: CloudApi = {
  checkUpdate: (hardwareModel, currentVersion) =>
    ipcRenderer.invoke('cloud:check-update', hardwareModel, currentVersion),
  
  downloadFirmware: (firmwareInfo) =>
    ipcRenderer.invoke('cloud:download-firmware', firmwareInfo),
  
  abortDownload: () =>
    ipcRenderer.invoke('cloud:abort-download'),
  
  downloadAndFlash: (firmwareInfo) =>
    ipcRenderer.invoke('cloud:download-and-flash', firmwareInfo),
  
  onDownloadProgress: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: DownloadProgress) => callback(progress);
    ipcRenderer.on('cloud:download-progress', handler);
    return () => ipcRenderer.removeListener('cloud:download-progress', handler);
  }
};

contextBridge.exposeInMainWorld('ble', bleApi);
contextBridge.exposeInMainWorld('firmware', firmwareApi);
contextBridge.exposeInMainWorld('logs', logApi);
contextBridge.exposeInMainWorld('cloud', cloudApi);

declare global {
  interface Window {
    ble: BleApi;
    firmware: FirmwareApi;
    logs: LogApi;
    cloud: CloudApi;
  }
}
