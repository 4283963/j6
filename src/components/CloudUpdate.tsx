import React, { useState, useCallback, useEffect } from 'react';
import type { CloudFirmwareInfo, CloudFirmwareResponse, DownloadProgress, SelectedFirmware } from '../types';

interface CloudUpdateProps {
  isConnected: boolean;
  onFirmwareLoaded: (firmware: SelectedFirmware) => void;
}

const CloudUpdate: React.FC<CloudUpdateProps> = ({ isConnected, onFirmwareLoaded }) => {
  const [hardwareModel, setHardwareModel] = useState('my-device-model');
  const [currentVersion, setCurrentVersion] = useState('1.0.0');
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<CloudFirmwareResponse | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    const cleanup = window.cloud.onDownloadProgress((progress) => {
      setDownloadProgress(progress);
    });
    return cleanup;
  }, []);

  const handleCheckUpdate = useCallback(async () => {
    if (!hardwareModel || !currentVersion) return;
    
    setChecking(true);
    setUpdateInfo(null);
    
    try {
      const result = await window.cloud.checkUpdate(hardwareModel, currentVersion);
      setUpdateInfo(result);
    } catch (error) {
      setUpdateInfo({
        success: false,
        hasUpdate: false,
        message: `Update check failed: ${error instanceof Error ? error.message : String(error)}`
      });
    } finally {
      setChecking(false);
    }
  }, [hardwareModel, currentVersion]);

  const handleDownloadAndFlash = useCallback(async (firmware: CloudFirmwareInfo) => {
    if (!isConnected) return;
    
    setIsDownloading(true);
    setDownloadProgress({
      phase: 'checking',
      percentage: 0,
      bytesDownloaded: 0,
      totalBytes: firmware.fileSize,
      message: 'Preparing download...'
    });

    try {
      const result = await window.cloud.downloadFirmware(firmware);
      
      if (result.success && result.fileData && result.filePath && result.fileName && result.fileSize !== undefined) {
        onFirmwareLoaded({
          filePath: result.filePath,
          fileName: result.fileName,
          fileSize: result.fileSize,
          fileData: result.fileData
        });
        
        setDownloadProgress({
          phase: 'completed',
          percentage: 100,
          bytesDownloaded: result.fileSize,
          totalBytes: result.fileSize,
          message: 'Firmware downloaded and ready to flash'
        });
      } else {
        throw new Error(result.error || 'Download failed');
      }
    } catch (error) {
      setDownloadProgress({
        phase: 'error',
        percentage: 0,
        bytesDownloaded: 0,
        totalBytes: firmware.fileSize,
        message: `Download failed: ${error instanceof Error ? error.message : String(error)}`
      });
    } finally {
      setIsDownloading(false);
    }
  }, [isConnected, onFirmwareLoaded]);

  const handleDownloadOnly = useCallback(async (firmware: CloudFirmwareInfo) => {
    setIsDownloading(true);
    setDownloadProgress({
      phase: 'checking',
      percentage: 0,
      bytesDownloaded: 0,
      totalBytes: firmware.fileSize,
      message: 'Preparing download...'
    });

    try {
      const result = await window.cloud.downloadFirmware(firmware);
      
      if (result.success && result.fileData && result.filePath && result.fileName && result.fileSize !== undefined) {
        onFirmwareLoaded({
          filePath: result.filePath,
          fileName: result.fileName,
          fileSize: result.fileSize,
          fileData: result.fileData
        });
      }
    } catch (error) {
      console.error('Download failed:', error);
    } finally {
      setIsDownloading(false);
    }
  }, [onFirmwareLoaded]);

  const handleAbortDownload = useCallback(async () => {
    await window.cloud.abortDownload();
    setIsDownloading(false);
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="p-4 rounded-lg border border-zinc-700 bg-zinc-800/50 mb-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-zinc-200">Cloud Firmware Update</h3>
        <button
          onClick={handleCheckUpdate}
          disabled={checking || isDownloading || !hardwareModel || !currentVersion}
          className="px-4 py-1.5 text-sm font-medium rounded-md bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-600 disabled:cursor-not-allowed text-white transition-colors flex items-center gap-2"
        >
          {checking ? (
            <>
              <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Checking...
            </>
          ) : (
            'Check Update'
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Hardware Model</label>
          <input
            type="text"
            value={hardwareModel}
            onChange={(e) => setHardwareModel(e.target.value)}
            className="w-full px-3 py-1.5 text-sm bg-zinc-900 border border-zinc-600 rounded-md text-zinc-200 focus:outline-none focus:border-purple-500"
            placeholder="e.g., my-device-model"
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Current Version</label>
          <input
            type="text"
            value={currentVersion}
            onChange={(e) => setCurrentVersion(e.target.value)}
            className="w-full px-3 py-1.5 text-sm bg-zinc-900 border border-zinc-600 rounded-md text-zinc-200 focus:outline-none focus:border-purple-500"
            placeholder="e.g., 1.0.0"
          />
        </div>
      </div>

      {updateInfo && !updateInfo.success && (
        <div className="p-3 rounded-md bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {updateInfo.message || 'Failed to check for updates'}
        </div>
      )}

      {updateInfo?.success && !updateInfo.hasUpdate && (
        <div className="p-3 rounded-md bg-green-500/10 border border-green-500/30 text-green-400 text-sm flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Firmware is up to date (v{updateInfo.currentVersion})
        </div>
      )}

      {updateInfo?.success && updateInfo.hasUpdate && updateInfo.latestVersion && (
        <div className="space-y-3">
          <div className="p-3 rounded-md bg-blue-500/10 border border-blue-500/30">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <span className="text-blue-400 font-medium">New Version Available!</span>
              </div>
              <span className="text-xs text-zinc-400">{updateInfo.latestVersion.releaseDate}</span>
            </div>
            
            <div className="grid grid-cols-2 gap-2 text-sm mb-3">
              <div>
                <span className="text-zinc-400">Current:</span>{' '}
                <span className="text-zinc-200">v{updateInfo.currentVersion}</span>
              </div>
              <div>
                <span className="text-zinc-400">Latest:</span>{' '}
                <span className="text-green-400 font-medium">v{updateInfo.latestVersion.version}</span>
              </div>
              <div>
                <span className="text-zinc-400">Size:</span>{' '}
                <span className="text-zinc-200">{formatBytes(updateInfo.latestVersion.fileSize)}</span>
              </div>
              <div>
                <span className="text-zinc-400">File:</span>{' '}
                <span className="text-zinc-200 font-mono text-xs">{updateInfo.latestVersion.fileName}</span>
              </div>
            </div>

            {updateInfo.latestVersion.releaseNotes && (
              <div className="mb-3">
                <div className="text-xs text-zinc-400 mb-1">Release Notes:</div>
                <p className="text-sm text-zinc-300 bg-zinc-900/50 p-2 rounded">{updateInfo.latestVersion.releaseNotes}</p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => handleDownloadAndFlash(updateInfo.latestVersion!)}
                disabled={!isConnected || isDownloading}
                className="flex-1 px-3 py-1.5 text-sm font-medium rounded-md bg-green-600 hover:bg-green-500 disabled:bg-zinc-600 disabled:cursor-not-allowed text-white transition-colors"
              >
                {isDownloading ? 'Downloading...' : 'Download & Flash'}
              </button>
              <button
                onClick={() => handleDownloadOnly(updateInfo.latestVersion!)}
                disabled={isDownloading}
                className="px-3 py-1.5 text-sm font-medium rounded-md bg-zinc-600 hover:bg-zinc-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white transition-colors"
              >
                Download Only
              </button>
            </div>
          </div>

          {isDownloading && (
            <button
              onClick={handleAbortDownload}
              className="w-full px-3 py-1.5 text-sm font-medium rounded-md bg-red-600 hover:bg-red-500 text-white transition-colors"
            >
              Abort Download
            </button>
          )}
        </div>
      )}

      {downloadProgress && (downloadProgress.phase === 'downloading' || downloadProgress.phase === 'error') && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
            <span>{downloadProgress.message}</span>
            {downloadProgress.speed && <span>{downloadProgress.speed}</span>}
          </div>
          <div className="relative h-2 bg-zinc-700 rounded-full overflow-hidden">
            <div
              className={`absolute inset-y-0 left-0 transition-all duration-300 rounded-full ${
                downloadProgress.phase === 'error' ? 'bg-red-500' : 'bg-purple-500'
              }`}
              style={{ width: `${downloadProgress.percentage}%` }}
            />
          </div>
          <div className="text-xs text-zinc-400 mt-1 text-center">
            {formatBytes(downloadProgress.bytesDownloaded)} / {formatBytes(downloadProgress.totalBytes)}
          </div>
        </div>
      )}
    </div>
  );
};

export default CloudUpdate;
