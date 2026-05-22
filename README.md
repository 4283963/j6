# BLE Firmware Flasher

A cross-platform desktop tool for flashing firmware to Bluetooth Low Energy (BLE) devices, built with Electron, React, and TypeScript.

## Features

- **BLE Device Scanning**: Discover nearby BLE devices with signal strength indicators
- **Device Connection**: Connect to devices for firmware flashing
- **XMODEM Protocol**: Reliable firmware transfer using XMODEM protocol with CRC16 checksum
- **Progress Tracking**: Real-time progress bar with status updates
- **Serial Console**: Real-time logging via Xterm.js with color-coded messages
- **Cross-Platform**: Supports macOS, Windows, and Linux

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Main Process                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │
│  │ BLE Manager │──│  XMODEM     │──│  IPC Handlers   │  │
│  │ (noble)     │  │  Protocol   │  │                 │  │
│  └─────────────┘  └─────────────┘  └─────────────────┘  │
└─────────────────────────────┬───────────────────────────┘
                              │
                      ContextBridge IPC
                              │
┌─────────────────────────────▼───────────────────────────┐
│                  Renderer Process                       │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │
│  │ Device List │──│ Flash       │──│ Xterm Console   │  │
│  │   UI        │  │ Progress    │  │                 │  │
│  └─────────────┘  └─────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Bluetooth adapter supporting BLE

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```

## Usage

1. **Scan for Devices**: Click "Start Scan" to discover nearby BLE devices
2. **Connect**: Click on a device to establish a connection
3. **Select Firmware**: Click "Select File" to choose a firmware binary (.bin, .hex, .elf)
4. **Flash**: Click "Start Flash" to begin the firmware update process
5. **Monitor**: Watch the progress bar and serial console for updates

## Technology Stack

- **Electron**: Cross-platform desktop framework
- **React 18**: UI library
- **TypeScript**: Type safety
- **@abandonware/noble**: BLE scanning and connection
- **Xterm.js**: Terminal emulator for serial console
- **Vite**: Build tool and dev server

## API

### IPC Channels

**BLE Operations:**
- `ble:start-scan` - Start scanning for BLE devices
- `ble:stop-scan` - Stop scanning
- `ble:get-devices` - Get list of discovered devices
- `ble:connect` - Connect to a device
- `ble:disconnect` - Disconnect from device
- `ble:is-connected` - Check connection status

**Firmware Operations:**
- `firmware:select-file` - Open file dialog for firmware selection
- `firmware:flash` - Start firmware flashing
- `firmware:abort` - Abort flashing process

**Events:**
- `ble:device-discovered` - New device found
- `ble:connection-changed` - Connection status updated
- `firmware:progress` - Flash progress update
- `log:entry` - New log entry

## License

MIT
