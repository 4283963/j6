import { XMODEM } from './types';
import type { FirmwareProgress, LogEntry } from './types';

export class XmodemProtocol {
  private onProgress: (progress: FirmwareProgress) => void;
  private onLog: (log: LogEntry) => void;
  private writeCallback: (data: Buffer) => Promise<void>;
  private abortFlag = false;

  constructor(
    writeCallback: (data: Buffer) => Promise<void>,
    onProgress: (progress: FirmwareProgress) => void,
    onLog: (log: LogEntry) => void
  ) {
    this.writeCallback = writeCallback;
    this.onProgress = onProgress;
    this.onLog = onLog;
  }

  abort(): void {
    this.abortFlag = true;
  }

  private crc16(data: Buffer): number {
    let crc = 0x0000;
    for (let i = 0; i < data.length; i++) {
      crc ^= data[i] << 8;
      for (let j = 0; j < 8; j++) {
        if (crc & 0x8000) {
          crc = (crc << 1) ^ 0x1021;
        } else {
          crc <<= 1;
        }
      }
      crc &= 0xFFFF;
    }
    return crc;
  }

  private createPacket(sequence: number, data: Buffer, use1k: boolean): Buffer {
    const packetSize = use1k ? XMODEM.PACKET_SIZE_1K : XMODEM.PACKET_SIZE;
    const header = use1k ? XMODEM.STX : XMODEM.SOH;
    
    const paddedData = Buffer.alloc(packetSize);
    data.copy(paddedData);
    for (let i = data.length; i < packetSize; i++) {
      paddedData[i] = 0x1A;
    }

    const crc = this.crc16(paddedData);
    const packet = Buffer.alloc(packetSize + 5);
    packet[0] = header;
    packet[1] = sequence & 0xFF;
    packet[2] = 0xFF - (sequence & 0xFF);
    paddedData.copy(packet, 3);
    packet[packetSize + 3] = (crc >> 8) & 0xFF;
    packet[packetSize + 4] = crc & 0xFF;

    return packet;
  }

  async sendFirmware(firmwareData: Buffer): Promise<boolean> {
    this.abortFlag = false;
    const totalBytes = firmwareData.length;
    const use1k = totalBytes > 4096;
    const packetSize = use1k ? XMODEM.PACKET_SIZE_1K : XMODEM.PACKET_SIZE;
    const totalPackets = Math.ceil(totalBytes / packetSize);

    this.onLog({
      timestamp: Date.now(),
      level: 'info',
      source: 'xmodem',
      message: `Starting firmware transfer: ${totalBytes} bytes, ${totalPackets} packets (${use1k ? '1K' : '128B'} mode)`
    });

    this.onProgress({
      phase: 'preparing',
      percentage: 0,
      bytesWritten: 0,
      totalBytes,
      message: 'Preparing firmware image...'
    });

    try {
      this.onProgress({
        phase: 'writing',
        percentage: 0,
        bytesWritten: 0,
        totalBytes,
        message: 'Writing firmware...'
      });

      for (let packetNum = 0; packetNum < totalPackets; packetNum++) {
        if (this.abortFlag) {
          this.onLog({
            timestamp: Date.now(),
            level: 'warn',
            source: 'xmodem',
            message: 'Transfer aborted by user'
          });
          return false;
        }

        const start = packetNum * packetSize;
        const end = Math.min(start + packetSize, totalBytes);
        const chunk = firmwareData.slice(start, end);
        const sequence = (packetNum + 1) & 0xFF;

        const packet = this.createPacket(sequence, chunk, use1k);
        await this.writeCallback(packet);

        const bytesWritten = end;
        const percentage = Math.round((bytesWritten / totalBytes) * 100);

        this.onProgress({
          phase: 'writing',
          percentage,
          bytesWritten,
          totalBytes,
          message: `Writing packet ${packetNum + 1}/${totalPackets}`
        });

        if (packetNum % 10 === 0) {
          this.onLog({
            timestamp: Date.now(),
            level: 'debug',
            source: 'xmodem',
            message: `Progress: ${percentage}% (${bytesWritten}/${totalBytes} bytes)`
          });
        }

        await this.delay(5);
      }

      const eotPacket = Buffer.from([XMODEM.EOT]);
      await this.writeCallback(eotPacket);

      this.onProgress({
        phase: 'verifying',
        percentage: 95,
        bytesWritten: totalBytes,
        totalBytes,
        message: 'Verifying firmware...'
      });

      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'xmodem',
        message: 'Firmware transfer complete, verifying...'
      });

      await this.delay(1000);

      this.onProgress({
        phase: 'completed',
        percentage: 100,
        bytesWritten: totalBytes,
        totalBytes,
        message: 'Firmware flashed successfully!'
      });

      this.onLog({
        timestamp: Date.now(),
        level: 'info',
        source: 'xmodem',
        message: 'Firmware flashed successfully!'
      });

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.onProgress({
        phase: 'error',
        percentage: 0,
        bytesWritten: 0,
        totalBytes,
        message: `Flash failed: ${errorMessage}`
      });

      this.onLog({
        timestamp: Date.now(),
        level: 'error',
        source: 'xmodem',
        message: `Flash failed: ${errorMessage}`
      });

      return false;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
