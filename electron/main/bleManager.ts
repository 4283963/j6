import * as noble from '@abandonware/noble';
import type { BleDevice, ConnectionStatus, FirmwareProgress, LogEntry } from './types';
import { XmodemProtocol } from './xmodem';

export class BleManager {
  private devices: Map<string, BleDevice> = new Map();
  private peripheral: any = null;
  private writeCharacteristic: any = null;
  private notifyCharacteristic: any = null;
  private xmodem: XmodemProtocol | null = null;
  private isScanning = false;

  private onDeviceDiscovered: (device: BleDevice) => void;
  private onConnectionChanged: (status: ConnectionStatus) => void;
  private onLog: (log: LogEntry) => void;
  private onProgress: (progress: FirmwareProgress) => void;

  constructor(
    onDeviceDiscovered: (device: BleDevice) => void,
    onConnectionChanged: (status: ConnectionStatus) => void,
    onLog: (log: LogEntry) => void,
    onProgress: (progress: FirmwareProgress) => void
  ) {
    this.onDeviceDiscovered = onDeviceDiscovered;
    this.onConnectionChanged = onConnectionChanged;
    this.onLog = onLog;
    this.onProgress = onProgress;
    this.setupNobleEvents();
  }

  private setupNobleEvents(): void {
    noble.on('stateChange', (state: string) => {
      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: `Bluetooth adapter state: ${state}`
      });

      if (state === 'poweredOn' && this.isScanning) {
        this.startScan();
      }
    });

    noble.on('discover', (peripheral: any) => {
      const device: BleDevice = {
        id: peripheral.id,
        name: peripheral.advertisement.localName || 'Unknown Device',
        address: peripheral.address,
        rssi: peripheral.rssi,
        serviceUuids: peripheral.advertisement.serviceUuids || []
      };

      if (!this.devices.has(device.id)) {
        this.devices.set(device.id, device);
        this.onDeviceDiscovered(device);

        this.onLog({
          timestamp: Date.now(),
          level: 'debug',
          source: 'ble',
          message: `Discovered: ${device.name} (${device.id}) RSSI: ${device.rssi}`
        });
      }
    });

    noble.on('scanStart', () => {
      this.isScanning = true;
      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: 'BLE scan started'
      });
    });

    noble.on('scanStop', () => {
      this.isScanning = false;
      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: 'BLE scan stopped'
      });
    });
  }

  startScan(serviceUuids: string[] = []): void {
    this.devices.clear();
    this.isScanning = true;

    if (noble.state === 'poweredOn') {
      noble.startScanning(serviceUuids, true);
    } else {
      this.onLog({
        timestamp: Date.now(),
        level: 'warn',
        source: 'ble',
        message: 'Bluetooth adapter not ready, waiting...'
      });
    }
  }

  stopScan(): void {
    noble.stopScanning();
    this.isScanning = false;
  }

  getDevices(): BleDevice[] {
    return Array.from(this.devices.values());
  }

  async connect(deviceId: string): Promise<boolean> {
    this.stopScan();

    const peripheral = noble._peripherals[deviceId];
    if (!peripheral) {
      this.onLog({
        timestamp: Date.now(),
        level: 'error',
        source: 'ble',
        message: `Device not found: ${deviceId}`
      });
      return false;
    }

    try {
      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: `Connecting to ${peripheral.advertisement.localName || deviceId}...`
      });

      await new Promise<void>((resolve, reject) => {
        peripheral.connect((error: Error) => {
          if (error) reject(error);
          else resolve();
        });
      });

      this.peripheral = peripheral;

      this.onConnectionChanged({
        connected: true,
        deviceId: peripheral.id,
        deviceName: peripheral.advertisement.localName
      });

      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: `Connected to ${peripheral.advertisement.localName || deviceId}`
      });

      await this.discoverServices();
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.onLog({
        timestamp: Date.now(),
        level: 'error',
        source: 'ble',
        message: `Connection failed: ${errorMessage}`
      });
      return false;
    }
  }

  private async discoverServices(): Promise<void> {
    if (!this.peripheral) return;

    try {
      const { services } = await new Promise<any>((resolve, reject) => {
        this.peripheral.discoverAllServicesAndCharacteristics(
          (error: Error, services: any[], characteristics: any[]) => {
            if (error) reject(error);
            else resolve({ services, characteristics });
          }
        );
      });

      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: `Discovered ${services.length} services`
      });

      for (const service of services) {
        const characteristics = service.characteristics || [];
        for (const char of characteristics) {
          const props = char.properties || [];
          
          if (props.includes('write') || props.includes('writeWithoutResponse')) {
            this.writeCharacteristic = char;
            this.onLog({
              timestamp: Date.now(),
              level: 'debug',
              source: 'ble',
              message: `Found write characteristic: ${char.uuid}`
            });
          }

          if (props.includes('notify') || props.includes('indicate')) {
            this.notifyCharacteristic = char;
            this.setupNotification(char);
          }
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.onLog({
        timestamp: Date.now(),
        level: 'error',
        source: 'ble',
        message: `Service discovery failed: ${errorMessage}`
      });
    }
  }

  private setupNotification(characteristic: any): void {
    characteristic.subscribe((error: Error) => {
      if (error) {
        this.onLog({
          timestamp: Date.now(),
          level: 'error',
          source: 'ble',
          message: `Failed to subscribe to notifications: ${error.message}`
        });
        return;
      }

      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'ble',
        message: 'Subscribed to device notifications'
      });
    });

    characteristic.on('data', (data: Buffer, isNotification: boolean) => {
      this.onLog({
        timestamp: Date.now(),
        level: 'debug',
        source: 'ble',
        message: `Received ${isNotification ? 'notification' : 'data'}: ${data.toString('hex')}`
      });
    });
  }

  async disconnect(): Promise<void> {
    if (this.peripheral) {
      try {
        await new Promise<void>((resolve) => {
          this.peripheral.disconnect(() => resolve());
        });

        this.onConnectionChanged({
          connected: false
        });

        this.onLog({
          timestamp: Date.now(),
          level: 'info',
          source: 'ble',
          message: 'Disconnected from device'
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.onLog({
          timestamp: Date.now(),
          level: 'error',
          source: 'ble',
          message: `Disconnect error: ${errorMessage}`
        });
      } finally {
        this.peripheral = null;
        this.writeCharacteristic = null;
        this.notifyCharacteristic = null;
      }
    }
  }

  async writeData(data: Buffer): Promise<void> {
    if (!this.writeCharacteristic) {
      throw new Error('No write characteristic available');
    }

    const withoutResponse = this.writeCharacteristic.properties?.includes('writeWithoutResponse');
    
    await new Promise<void>((resolve, reject) => {
      this.writeCharacteristic.write(data, withoutResponse, (error: Error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  async flashFirmware(firmwareData: Buffer): Promise<boolean> {
    if (!this.writeCharacteristic) {
      this.onLog({
        timestamp: Date.now(),
        level: 'error',
        source: 'ble',
        message: 'Cannot flash: not connected to device'
      });
      return false;
    }

    this.xmodem = new XmodemProtocol(
      async (data) => this.writeData(data),
      this.onProgress,
      this.onLog
    );

    const success = await this.xmodem.sendFirmware(firmwareData);
    this.xmodem = null;
    return success;
  }

  abortFlash(): void {
    if (this.xmodem) {
      this.xmodem.abort();
    }
  }

  isConnected(): boolean {
    return this.peripheral && this.peripheral.state === 'connected';
  }

  cleanup(): void {
    this.stopScan();
    if (this.xmodem) {
      this.xmodem.abort();
    }
    if (this.peripheral) {
      this.peripheral.disconnect();
    }
    noble.removeAllListeners();
  }
}
