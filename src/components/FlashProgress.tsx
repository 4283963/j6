import React from 'react';
import type { FirmwareProgress, SelectedFirmware } from '../types';

interface FlashProgressProps {
  progress: FirmwareProgress;
  firmware: SelectedFirmware | null;
  onSelectFile: () => void;
  onStartFlash: () => void;
  onAbortFlash: () => void;
  isConnected: boolean;
}

const FlashProgress: React.FC<FlashProgressProps> = ({
  progress,
  firmware,
  onSelectFile,
  onStartFlash,
  onAbortFlash,
  isConnected
}) => {
  const isFlashing = progress.phase === 'preparing' || progress.phase === 'writing' || progress.phase === 'verifying';

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const getPhaseColor = () => {
    switch (progress.phase) {
      case 'preparing':
        return 'bg-blue-500';
      case 'completed':
        return 'bg-green-500';
      case 'error':
        return 'bg-red-500';
      case 'writing':
        return 'bg-blue-500';
      case 'verifying':
        return 'bg-yellow-500';
      default:
        return 'bg-zinc-500';
    }
  };

  return (
    <div className="h-full flex flex-col">
      <h2 className="text-lg font-semibold text-zinc-200 mb-4">Firmware Flash</h2>

      <div className="space-y-4">
        <div className="p-4 rounded-lg border border-zinc-700 bg-zinc-800/50">
          <div className="flex items-center justify-between mb-2">
      <span className="text-sm text-zinc-300">Selected File</span>
      <button
        onClick={onSelectFile}
        disabled={isFlashing}
        className="px-4 py-1.5 text-sm font-medium rounded-md bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-600 disabled:cursor-not-allowed text-white transition-colors"
      >
        Select File
      </button>
    </div>
    {firmware ? (
      <div className="mt-3 space-y-1">
        <div className="text-sm font-mono text-zinc-200">{firmware.fileName}</div>
        <div className="text-xs text-zinc-400">{formatBytes(firmware.fileSize)}</div>
      </div>
    ) : (
      <div className="mt-3 text-sm text-zinc-500">No file selected</div>
    )}
  </div>

        <div className="p-4 rounded-lg border border-zinc-700 bg-zinc-800/50">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-zinc-300">Flash Progress</span>
            <span className={`text-sm font-medium ${
              progress.phase === 'error' ? 'text-red-400' :
              progress.phase === 'completed' ? 'text-green-400' : 'text-zinc-400'
            }`}>
              {progress.phase.charAt(0).toUpperCase() + progress.phase.slice(1)}
            </span>
          </div>

          <div className="relative h-8 bg-zinc-700 rounded-full overflow-hidden">
            <div
              className={`absolute inset-y-0 left-0 transition-all duration-300 rounded-full ${getPhaseColor()}
              style={{ width: `${progress.percentage}%` }}
            />
            <div className="absolute inset-0 flex items-center justify-center text-sm font-medium text-white">
              {progress.percentage}%
            </div>
          </div>

          {progress.totalBytes > 0 && (
            <div className="mt-2 text-xs text-zinc-400 text-center">
              {formatBytes(progress.bytesWritten)} / {formatBytes(progress.totalBytes)}
            </div>
          )}

          {progress.message && (
            <div className={`mt-2 text-sm text-center ${
              progress.phase === 'error' ? 'text-red-400' : 'text-zinc-300'
            }`}>
              {progress.message}
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            onClick={onStartFlash}
            disabled={!firmware || !isConnected || isFlashing}
            className="flex-1 px-4 py-2.5 text-sm font-medium rounded-md bg-green-600 hover:bg-green-500 disabled:bg-zinc-600 disabled:cursor-not-allowed text-white transition-colors"
          >
            {isFlashing ? 'Flashing...' : 'Start Flash'}
          </button>
          <button
            onClick={onAbortFlash}
            disabled={!isFlashing}
            className="px-4 py-2.5 text-sm font-medium rounded-md bg-red-600 hover:bg-red-500 disabled:bg-zinc-600 disabled:cursor-not-allowed text-white transition-colors"
          >
            Abort
          </button>
        </div>

        {!isConnected && (
          <div className="text-xs text-yellow-400 text-center">
            Connect to a device before flashing
          </div>
        )}
      </div>
    </div>
  );
};

export default FlashProgress;
