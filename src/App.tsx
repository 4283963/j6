import React, { useState, useEffect, useCallback } from 'react';
import DeviceList from './components/DeviceList';
import FlashProgress from './components/FlashProgress';
import LogConsole from './components/LogConsole';
import CloudUpdate from './components/CloudUpdate';
import type { BleDevice, ConnectionStatus, FirmwareProgress, LogEntry, SelectedFirmware } from './types';

const App: React.FC = () => {
  const [devices, setDevices] = useState<BleDevice[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({ connected: false });
  const [firmware, setFirmware] = useState<SelectedFirmware | null>(null);
  const [progress, setProgress] = useState<FirmwareProgress>({
    phase: 'idle',
    percentage: 0,
    bytesWritten: 0,
    totalBytes: 0
  });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [bleError, setBleError] = useState<string | null>(null);
  const [bleAvailable, setBleAvailable] = useState(true);
  const [bleState, setBleState] = useState<string>('unknown');

  useEffect(() => {
    const cleanup1 = window.ble.onDeviceDiscovered((device) => {
      setDevices((prev) => {
        const exists = prev.find((d) => d.id === device.id);
        if (exists) {
          return prev.map((d) => (d.id === device.id ? device : d));
        }
        return [...prev, device];
      });
    });

    const cleanup2 = window.ble.onConnectionChanged((status) => {
      setConnectionStatus(status);
      if (!status.connected) {
        setProgress({
          phase: 'idle',
          percentage: 0,
          bytesWritten: 0,
          totalBytes: 0
        });
      }
    });

    const cleanup3 = window.firmware.onProgress((p) => {
      setProgress(p);
    });

    const cleanup4 = window.logs.onEntry((log) => {
      setLogs((prev) => [...prev, log]);
    });

    const cleanup5 = window.ble.onInitError((error) => {
      setBleError(error);
      setBleAvailable(false);
    });

    const cleanup6 = window.ble.onUnavailable(() => {
      setBleAvailable(false);
    });

    const cleanup7 = window.ble.onAvailable(() => {
      setBleAvailable(true);
      setBleError(null);
    });

    const cleanup8 = window.ble.onPoweredOff(() => {
      setBleAvailable(false);
    });

    const cleanup9 = window.ble.onUnauthorized(() => {
      setBleAvailable(false);
      setBleError('Bluetooth permission denied. Please grant access in system settings.');
    });

    const cleanup10 = window.ble.onStateChanged((state) => {
      setBleState(state);
    });

    window.ble.getStatus().then((status) => {
      setBleAvailable(status.available);
      setBleError(status.error);
      setBleState(status.state);
    });

    return () => {
      cleanup1();
      cleanup2();
      cleanup3();
      cleanup4();
      cleanup5();
      cleanup6();
      cleanup7();
      cleanup8();
      cleanup9();
      cleanup10();
    };
  }, []);

  const handleStartScan = useCallback(async () => {
    if (!bleAvailable || bleError) {
      return;
    }
    setDevices([]);
    setIsScanning(true);
    const result = await window.ble.startScan([]);
    if (!result.success) {
      setIsScanning(false);
    }
  }, [bleAvailable, bleError]);

  const handleStopScan = useCallback(async () => {
    setIsScanning(false);
    await window.ble.stopScan();
  }, []);

  const handleConnect = useCallback(async (deviceId: string) => {
    if (connectionStatus.deviceId === deviceId) {
      await window.ble.disconnect();
    } else {
      await window.ble.connect(deviceId);
    }
  }, [connectionStatus.deviceId]);

  const handleSelectFile = useCallback(async () => {
    const result = await window.firmware.selectFile();
    if (result.success && result.filePath && result.fileName && result.fileSize !== undefined && result.fileData) {
      setFirmware({
        filePath: result.filePath,
        fileName: result.fileName,
        fileSize: result.fileSize,
        fileData: result.fileData
      });
    }
  }, []);

  const handleStartFlash = useCallback(async () => {
    if (!firmware) return;
    setProgress({
      phase: 'preparing',
      percentage: 0,
      bytesWritten: 0,
      totalBytes: firmware.fileSize
    });
    await window.firmware.flash(firmware.fileData);
  }, [firmware]);

  const handleAbortFlash = useCallback(async () => {
    await window.firmware.abort();
  }, []);

  const handleFirmwareLoaded = useCallback((firmware: SelectedFirmware) => {
    setFirmware(firmware);
  }, []);

  const getStatusBadge = () => {
    if (bleError) {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm bg-red-500/20 text-red-400 border border-red-500/30">
          <span className="w-2 h-2 bg-red-500 rounded-full" />
          Error
        </div>
      );
    }
    
    if (!bleAvailable) {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
          <span className="w-2 h-2 bg-yellow-500 rounded-full" />
          Unavailable
        </div>
      );
    }

    if (connectionStatus.connected) {
      return (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm bg-green-500/20 text-green-400 border border-green-500/30">
          <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          Connected: {connectionStatus.deviceName || 'Device'}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm bg-zinc-700/50 text-zinc-400 border border-zinc-600">
        <span className="w-2 h-2 bg-zinc-500 rounded-full" />
        Ready
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col bg-zinc-900">
      <header className="flex items-center justify-between px-6 py-4 bg-zinc-800/80 border-b border-zinc-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-bold text-zinc-100">BLE Firmware Flasher</h1>
            <p className="text-xs text-zinc-400">Bluetooth Low Energy Device Firmware Upgrade Tool</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {getStatusBadge()}

          <button
            onClick={isScanning ? handleStopScan : handleStartScan}
            disabled={!bleAvailable || !!bleError}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
              !bleAvailable || bleError
                ? 'bg-zinc-600 text-zinc-400 cursor-not-allowed'
                : isScanning
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            {isScanning ? 'Stop Scan' : 'Start Scan'}
          </button>
        </div>
      </header>

      {bleError && (
        <div className="px-6 py-3 bg-red-500/10 border-b border-red-500/30">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <p className="text-sm text-red-400 font-medium">Bluetooth Error</p>
              <p className="text-xs text-red-300/80 mt-0.5">{bleError}</p>
            </div>
          </div>
        </div>
      )}

      {!bleAvailable && !bleError && (
        <div className="px-6 py-3 bg-yellow-500/10 border-b border-yellow-500/30">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <p className="text-sm text-yellow-400 font-medium">Bluetooth Unavailable</p>
              <p className="text-xs text-yellow-300/80 mt-0.5">
                Please ensure Bluetooth is turned on and the app has the necessary permissions.
                Adapter state: {bleState}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="w-80 flex-shrink-0 border-r border-zinc-700 p-4 bg-zinc-800/30 overflow-hidden">
          <DeviceList
            devices={devices}
            onConnect={handleConnect}
            isScanning={isScanning}
            connectedDeviceId={connectionStatus.deviceId}
          />
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-zinc-700 bg-zinc-800/20">
            <CloudUpdate
              isConnected={connectionStatus.connected && bleAvailable && !bleError}
              onFirmwareLoaded={handleFirmwareLoaded}
            />
            <FlashProgress
              progress={progress}
              firmware={firmware}
              onSelectFile={handleSelectFile}
              onStartFlash={handleStartFlash}
              onAbortFlash={handleAbortFlash}
              isConnected={connectionStatus.connected && bleAvailable && !bleError}
            />
          </div>

          <div className="flex-1 p-4 overflow-hidden">
            <LogConsole logs={logs} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
