import React, { useEffect, useRef, useState } from 'react';
import { Minus, X } from 'lucide-react';
import { CliSessionState, Device, VendorMode } from '../../engine/types';
import { autocompleteCli, getCliHelpLines, getCliPrompt } from '../../engine/cli';
import { TipWrap } from './Tip';

export interface TerminalLogEntry {
  id: string;
  prompt: string;
  command: string;
  lines: string[];
}

export interface TerminalWindowState {
  deviceId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
}

/** Shared CLI input behaviour (Enter / Tab / ? / history / Ctrl+Z / Ctrl+C). */
export const useCliInput = (
  device: Device | null,
  session: CliSessionState | null,
  vendor: VendorMode,
  onExecute: (deviceId: string, command: string) => void,
) => {
  const [input, setInput] = useState('');
  const [inlineHelp, setInlineHelp] = useState<string[] | null>(null);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const escPending = useRef(false);

  const submit = () => {
    if (!device) return;
    setInlineHelp(null);
    setHistoryIdx(-1);
    onExecute(device.id, input);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!device || !session) return;
    // ESC prefix (Comware: ESC_B back one word, ESC_D delete to end of word)
    if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      escPending.current = true;
      return;
    }
    if (escPending.current) {
      escPending.current = false;
      const el = e.currentTarget;
      const pos = el.selectionStart ?? input.length;
      const k = e.key.toLowerCase();
      if (k === 'b' || k === 'd') {
        e.preventDefault();
        if (k === 'b') {
          const left = input.slice(0, pos).replace(/\S+\s*$/, '');
          setInput(input);
          requestAnimationFrame(() => el.setSelectionRange(left.length, left.length));
        } else {
          const rest = input.slice(pos).replace(/^\s*\S+/, '');
          const value = input.slice(0, pos) + rest;
          setInput(value);
          requestAnimationFrame(() => el.setSelectionRange(pos, pos));
        }
        return;
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const res = autocompleteCli(input, device, session, vendor);
      setInput(res.completed);
      setInlineHelp(res.suggestions.length > 0 ? res.suggestions.map((s) => `  ${s}`) : null);
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      setInlineHelp(getCliHelpLines(device, session, vendor, input));
      return;
    }
    if (e.key === 'ArrowUp' || (e.ctrlKey && (e.key === 'p' || e.key === 'P'))) {
      e.preventDefault();
      const hist = session.history;
      if (hist.length === 0) return;
      const idx = historyIdx === -1 ? hist.length - 1 : Math.max(0, historyIdx - 1);
      setHistoryIdx(idx);
      setInput(hist[idx]);
      return;
    }
    if (e.key === 'ArrowDown' || (e.ctrlKey && (e.key === 'n' || e.key === 'N'))) {
      e.preventDefault();
      if (historyIdx === -1) return;
      if (historyIdx >= session.history.length - 1) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        setHistoryIdx(historyIdx + 1);
        setInput(session.history[historyIdx + 1]);
      }
      return;
    }
    if (e.ctrlKey && (e.key === 'r' || e.key === 'R')) {
      // Comware CTRL_R: redisplay the current line (no-op refresh here)
      e.preventDefault();
      return;
    }
    if (e.ctrlKey && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (device.type !== 'pc' && device.type !== 'sta') onExecute(device.id, 'return');
      return;
    }
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      setInput('');
      setInlineHelp(null);
      return;
    }
    // Comware command-line editing hotkeys (official CLI hotkey table)
    if (e.ctrlKey && !e.altKey && !e.metaKey) {
      const el = e.currentTarget;
      const pos = el.selectionStart ?? input.length;
      const end = input.length;
      const set = (value: string, caret: number) => {
        e.preventDefault();
        setInput(value);
        setInlineHelp(null);
        requestAnimationFrame(() => el.setSelectionRange(caret, caret));
      };
      const k = e.key.toLowerCase();
      if (k === 'a') return set(input, 0);
      if (k === 'e') return set(input, end);
      if (k === 'b') return set(input, Math.max(0, pos - 1));
      if (k === 'f') return set(input, Math.min(end, pos + 1));
      if (k === 'd') return set(input.slice(0, pos) + input.slice(pos + 1), pos);
      if (k === 'h') return set(input.slice(0, Math.max(0, pos - 1)) + input.slice(pos), Math.max(0, pos - 1));
      if (k === 'w') {
        const left = input.slice(0, pos).replace(/\S+\s*$/, '');
        return set(left + input.slice(pos), left.length);
      }
      if (k === 'x') return set(input.slice(pos), 0);
      if (k === 'y') return set(input.slice(0, pos), pos);
    }
  };

  return { input, setInput, inlineHelp, setInlineHelp, submit, handleKeyDown };
};

interface Props {
  win: TerminalWindowState;
  device: Device;
  session: CliSessionState;
  logs: TerminalLogEntry[];
  vendor: VendorMode;
  onExecute: (deviceId: string, command: string) => void;
  onClose: (deviceId: string) => void;
  onMinimize: (deviceId: string) => void;
  onFocus: (deviceId: string) => void;
  onMove: (deviceId: string, x: number, y: number) => void;
  onResize: (deviceId: string, w: number, h: number) => void;
  fontSize?: number;
  theme?: 'dark' | 'green' | 'light';
}

const TERM_PALETTES = {
  dark: { bg: '#0c0c0c', text: '#cccccc', prompt: '#ffffff', help: '#9e9e9e', err: '#e57373', diag: '#ffb74d' },
  green: { bg: '#061006', text: '#6fdf6f', prompt: '#a8f0a8', help: '#4f9f4f', err: '#ff8a80', diag: '#ffd54f' },
  light: { bg: '#ffffff', text: '#3c4043', prompt: '#1a1d21', help: '#8a9199', err: '#c0392b', diag: '#b26a00' },
} as const;

/**
 * HCL-style standalone CLI window: dark title bar with device name,
 * black console body, inline prompt. Drag title bar to move, corner to resize.
 */
export const TerminalWindow: React.FC<Props> = ({
  win,
  device,
  session,
  logs,
  vendor,
  onExecute,
  onClose,
  onMinimize,
  onFocus,
  onMove,
  onResize,
  fontSize = 12.5,
  theme = 'dark',
}) => {
  const pal = TERM_PALETTES[theme];
  const { input, setInput, inlineHelp, setInlineHelp, handleKeyDown } = useCliInput(device, session, vendor, onExecute);
  const [autoCfg, setAutoCfg] = useState(device.type !== 'pc' && device.type !== 'sta');
  useEffect(() => {
    setAutoCfg(device.type !== 'pc' && device.type !== 'sta');
  }, [device.id, device.type]);
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // HCL habit: CTRL_C / CTRL_D breaks the auto-configuration banner
    if (autoCfg && e.ctrlKey && (e.key === 'c' || e.key === 'C' || e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      setAutoCfg(false);
      return;
    }
    handleKeyDown(e);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const resizeRef = useRef<{ sw: number; sh: number; sx: number; sy: number } | null>(null);

  const prompt = getCliPrompt(device, session, vendor);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, inlineHelp, win.minimized]);

  useEffect(() => {
    if (!win.minimized) inputRef.current?.focus();
  }, [win.minimized, win.z]);

  if (win.minimized) return null;

  return (
    <div
      className="absolute pointer-events-auto flex flex-col rounded-md overflow-hidden shadow-[0_8px_28px_rgba(0,0,0,0.35)] border border-[#1d2126]"
      style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
      onPointerDown={() => onFocus(device.id)}
    >
      {/* Title bar */}
      <div
        className="h-8 shrink-0 flex items-center justify-between px-2.5 bg-[#2b3138] text-[#e6e8eb] select-none cursor-move"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = { dx: e.clientX - win.x, dy: e.clientY - win.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          onMove(device.id, Math.min(Math.max(0, e.clientX - dragRef.current.dx), Math.max(0, window.innerWidth - 160)), Math.min(Math.max(0, e.clientY - dragRef.current.dy), Math.max(0, window.innerHeight - 48)));
        }}
        onPointerUp={() => (dragRef.current = null)}
        onDoubleClick={() => onMinimize(device.id)}
      >
        <span className="text-xs font-medium truncate">{device.name}</span>
        <div className="flex items-center gap-0.5">
          <TipWrap label="最小化">
            <button
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#3c434c] text-[#aeb4bb]"
              aria-label="最小化"
              onClick={() => onMinimize(device.id)}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          </TipWrap>
          <TipWrap label="关闭">
            <button
              className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#c0392b] hover:text-white text-[#aeb4bb]"
              aria-label="关闭"
              onClick={() => onClose(device.id)}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </TipWrap>
        </div>
      </div>

      {/* Console body */}
      <div
        ref={scrollRef}
        className="hcl-terminal-scroll select-text flex-1 min-h-0 overflow-y-auto px-2.5 py-2 font-mono leading-[1.45] cursor-text"
        style={{ background: pal.bg, color: pal.text, fontSize }}
        onClick={() => {
          // don't steal focus (and collapse an active text selection) when the user is copying log text
          if (!window.getSelection()?.toString()) inputRef.current?.focus();
        }}
      >
        {autoCfg ? (
          <div className="whitespace-pre-wrap">Automatic configuration is running, press CTRL_C or CTRL_D to break.</div>
        ) : device.type !== 'pc' && device.type !== 'sta' ? (
          <div className="whitespace-pre-wrap">Automatic configuration broken. Press ENTER to get started.</div>
        ) : (
          <div className="whitespace-pre-wrap">NetLab 终端 — 输入 help 查看可用命令。</div>
        )}
        <div>&nbsp;</div>
        {logs.map((entry) => (
          <div key={entry.id}>
            <div className="whitespace-pre-wrap">
              <span style={{ color: pal.prompt }}>{entry.prompt}</span> {entry.command}
            </div>
            {entry.lines.map((line, i) => (
              <div
                key={i}
                className="whitespace-pre-wrap"
                style={line.startsWith('Error') ? { color: pal.err } : line.includes('[诊断提示]') ? { color: pal.diag } : undefined}
              >
                {line === '' ? '\u00a0' : line}
              </div>
            ))}
          </div>
        ))}
        {inlineHelp && (
          <div style={{ color: pal.help }}>
            {inlineHelp.map((l, i) => (
              <div key={i} className="whitespace-pre-wrap">{l}</div>
            ))}
          </div>
        )}
        {/* Active input line */}
        <div className="flex items-center">
          <span className="whitespace-pre" style={{ color: pal.prompt }}>{prompt}&nbsp;</span>
          <div className="relative flex-1">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => {
                const v = e.target.value;
                if (v.endsWith('?')) {
                  setInlineHelp(getCliHelpLines(device, session, vendor, v.slice(0, -1)));
                  setInput(v.slice(0, -1));
                } else {
                  setInput(v);
                }
              }}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (text.includes('\n')) {
                  e.preventDefault();
                  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
                    .forEach((l) => onExecute(device.id, l));
                  setInput('');
                  setInlineHelp(null);
                }
              }}
              onKeyDown={onKeyDown}
              className="w-full select-text bg-transparent outline-none border-none font-mono p-0 caret-transparent"
              style={{ color: pal.text, fontSize }}
              spellCheck={false}
              autoComplete="off"
            />
            <span
              className="hcl-caret absolute top-[2px] w-[7px] pointer-events-none"
              style={{ left: `${input.length}ch`, background: pal.text, height: fontSize + 3 }}
            />
          </div>
        </div>
      </div>

      {/* Resize handle */}
      <div
        className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
        onPointerDown={(e) => {
          e.stopPropagation();
          resizeRef.current = { sw: win.w, sh: win.h, sx: e.clientX, sy: e.clientY };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!resizeRef.current) return;
          const r = resizeRef.current;
          onResize(device.id, Math.max(360, r.sw + e.clientX - r.sx), Math.max(200, r.sh + e.clientY - r.sy));
        }}
        onPointerUp={() => (resizeRef.current = null)}
      />
    </div>
  );
};