import React from 'react';
import type { BleDevice } from '../types';

interface DeviceListProps {
  devices: BleDevice[];
  onConnect: (deviceId: string) => void;
  isScanning: boolean;
  connectedDeviceId?: string;
}

const DeviceList: React.FC<DeviceListProps> = ({ devices, onConnect, isScanning, connectedDeviceId }) => {
  const getRssiColor = (rssi: number) => {
    if (rssi > -50) return 'text-green-400';
    if (rssi > -70) return 'text-yellow-400';
    return 'text-red-400';
  };

  const getRssiBars = (rssi: number) => {
    if (rssi > -50) return '▮▮▮▮';
    if (rssi > -70) return '▮▮▮▯';
    if (rssi > -85) return '▮▮▯▯';
    return '▮▯▯▯';
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-zinc-200">BLE Devices</h2>
        {isScanning && (
          <span className="text-xs text-blue-400 animate-pulse">Scanning...</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2">
        {devices.length === 0 ? (
          <div className="text-center text-zinc-500 py-8">
            {isScanning ? (
              <div className="space-y-2">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p>Searching for devices...</p>
              </div>
            ) : (
              <p>No devices found. Click "Scan" to start.</p>
            )}
          </div>
        ) : (
          devices.map((device) => (
            <div
              key={device.id}
              className={`p-3 rounded-lg border transition-all cursor-pointer hover:bg-zinc-700/50 ${
                connectedDeviceId === device.id
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-zinc-700 bg-zinc-800/50 hover:border-zinc-600'
              }`}
              onClick={() => onConnect(device.id)}
            >
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-zinc-100 truncate">{device.name}</div>
                  <div className="text-xs text-zinc-400 font-mono mt-1">
                    {device.address || device.id.slice(0, 16)}...
                  </div>
                </div>
                <div className="text-right ml-4">
                  <div className={`text-sm font-mono ${getRssiColor(device.rssi)}`}>
                    {getRssiBars(device.rssi)}
                  </div>
                  <div className={`text-xs font-mono ${getRssiColor(device.rssi)}`}>
                    {device.rssi} dBm
                  </div>
                </div>
              </div>
              {device.serviceUuids.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {device.serviceUuids.slice(0, 3).map((uuid) => (
                    <span
                      key={uuid}
                      className="text-xs px-2 py-0.5 rounded bg-zinc-700 text-zinc-300 font-mono"
                    >
                      {uuid.slice(0, 8)}
                    </span>
                  ))}
                  {device.serviceUuids.length > 3 && (
                    <span className="text-xs text-zinc-500">+{device.serviceUuids.length - 3}</span>
                  )}
                </div>
              )}
              {connectedDeviceId === device.id && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-xs text-green-400">Connected</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default DeviceList;
