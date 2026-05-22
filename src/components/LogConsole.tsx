import React, { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import type { LogEntry } from '../types';

interface LogConsoleProps {
  logs: LogEntry[];
}

const LogConsole: React.FC<LogConsoleProps> = ({ logs }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const logsRef = useRef<number>(0);

  useEffect(() => {
    if (!containerRef.current && !terminalRef.current) {
      const term = new Terminal({
        fontFamily: '"JetBrains Mono", 'Fira Code', 'Menlo', 'Consolas', monospace,
        fontSize: 12,
        lineHeight: 1.5,
        theme: {
          background: '#0f172a',
          foreground: '#e2e8f0',
          cursor: '#38bdf8',
          cursorAccent: '#0f172a',
          selectionBackground: 'rgba(56, 189, 248, 0.3',
          black: '#1e293b',
          red: '#f87171',
          green: '#4ade80',
          yellow: '#facc15',
          blue: '#60a5fa',
          magenta: '#c084fc',
          cyan: '#22d3ee',
          white: '#e2e8f0',
          brightBlack: '#475569',
          brightRed: '#fca5a5',
          brightGreen: '#86efac',
          brightYellow: '#fde047',
          brightBlue: '#93c5fd',
          brightMagenta: '#d8b4fe',
          brightCyan: '#67e8f9',
          brightWhite: '#f1f5f9'
        },
        cursorBlink: true,
        scrollback: 5000,
        convertEol: true
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      fitAddon.fit();

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      const handleResize = () => {
        fitAddon.fit();
      };

      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
        term.dispose();
        terminalRef.current = null;
        fitAddonRef.current = null;
      };
    }
  }, []);

  useEffect(() => {
    if (terminalRef.current && logs.length > logsRef.current) {
      const newLogs = logs.slice(logsRef.current);
      logsRef.current = logs.length;

      newLogs.forEach((log) => {
        const time = new Date(log.timestamp).toLocaleTimeString();
        let prefix = '';
        let colorCode = '';

        switch (log.level) {
          case 'info':
            colorCode = '\x1b[36m';
            prefix = '[INFO]';
            break;
          case 'warn':
            colorCode = '\x1b[33m';
            prefix = '[WARN]';
            break;
          case 'error':
            colorCode = '\x1b[31m';
            prefix = '[ERROR]';
            break;
          case 'debug':
            colorCode = '\x1b[35m';
            prefix = '[DEBUG]';
            break;
        }

        const sourceColor = log.source === 'ble' ? '\x1b[34m' : log.source === 'xmodem' ? '\x1b[32m' : '\x1b[37m';
        const line = `\x1b[90m[${time}]\x1b[0m ${colorCode}${prefix}\x1b[0m ${sourceColor}[${log.source.toUpperCase()}]\x1b[0m ${log.message}\r\n`;

        terminalRef.current!.write(line);
      });
    }
  }, [logs]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-zinc-200">Serial Console</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">{logs.length} lines</span>
        </div>
      </div>
      <div
        ref={containerRef}
        className="flex-1 rounded-lg overflow-hidden border border-zinc-700"
        style={{ minHeight: '200px' }}
      />
    </div>
  );
};

export default LogConsole;
