import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Settings,
  Link2,
  Pencil,
  Trash2,
  TerminalSquare,
  FilePlus2,
  FolderOpen,
  Save,
  ZoomIn,
  ZoomOut,
  Maximize,
  Grid3X3,
  Tags,
  RotateCcw,
  HelpCircle,
  LayoutTemplate,
  ArrowLeftRight,
  Hand,
  MousePointer2,
  Undo2,
  Redo2,
  Type,
  Circle,
  Camera,
  Eye,
  EyeOff,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import {
  Annotation,
  CliSessionState,
  Device,
  DeviceType,
  Link,
  PingResult,
  Topology,
  VendorMode,
} from '../../engine/types';
import { computeNetworkState } from '../../engine/network';
import { isValidTopology } from '../../engine/validate';
import { createInitialSession, executeCliCommand, getCliPrompt } from '../../engine/cli';
import { createDevice, formatIfShort, getHclDeviceName, getModelSpec } from '../../engine/vendor';
import { LabDefinition, LabPack, LabPackId, SANDBOX_PRESETS } from '../../data/labs';
import { HclCanvas, Viewport } from './Canvas';
import { HclDeviceTile } from './icons';
import { TerminalWindow, TerminalLogEntry, TerminalWindowState } from './TerminalWindow';
import {
  ContextMenu,
  MenuItem,
  PortPicker,
  DeviceFlyout,
  FlyoutModel,
  ConfigDialog,
  RenameDialog,
  SaveReminderDialog,
  SettingsDialog,
} from './menus';
import { HelpDialog } from './HelpWindow';
import { SandboxPanels, LabPanel, LabCheckResult, DeviceInspector, CapturePanel } from './panels';
import { DeviceSidebar, SIDEBAR_GROUPS } from './Sidebar';
import { buildPingPackets, buildDhcpPackets, writePcap, resetCaptureSeq, CapturedPacket } from '../../engine/capture';
import { TipWrap } from './Tip';
import { loadSettings, saveSettings, NetlabSettings } from './settings';

interface Props {
  mode: 'sandbox' | 'lab';
  vendor: VendorMode;
  topology: Topology;
  onTopologyChange: (updater: Topology | ((prev: Topology) => Topology)) => void;
  onSwitchMode: (mode: 'sandbox' | 'lab') => void;
  onVendorChange: (v: VendorMode) => void;
  onOpenCheatSheet: () => void;
  // lab-only
  labs?: LabDefinition[];
  labPacks?: LabPack[];
  activePackId?: LabPackId;
  onSelectPack?: (id: LabPackId) => void;
  activeLab?: LabDefinition;
  passedLabIds?: Set<string>;
  onSelectLab?: (id: string) => void;
  onResetLab?: () => void;
  onLabPassed?: (id: string) => void;
}

const FLYOUTS: Record<string, FlyoutModel[]> = Object.fromEntries(
  SIDEBAR_GROUPS.map((g) => [g.kind, g.models]),
);

const SIDEBAR_KEY = 'netlab_sidebar_collapsed_v1';

/** Last exported / imported canvas snapshot; null until first sandbox mount. */
let savedBaselineJson: string | null = null;

interface NetlabBridge {
  onRequestClose: (cb: () => void) => void;
  allowExit: () => void;
}
const getBridge = (): NetlabBridge | null =>
  ((window as unknown as { netlabBridge?: NetlabBridge }).netlabBridge ?? null);

let idSeq = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${idSeq++}`;

/** Toolbar button with instant hover tooltip (module scope: stable identity). */
const ToolButton: React.FC<{
  title: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ title, onClick, active, disabled, children }) => (
  <TipWrap label={title} disabled={disabled}>
    <button
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`w-7 h-7 flex items-center justify-center rounded ${
        disabled
          ? 'text-[#c6cbd1] cursor-default'
          : active
            ? 'bg-[#dbeafe] text-[#1e88e5]'
            : 'text-[#5a6067] hover:bg-[#e8ebee]'
      }`}
    >
      {children}
    </button>
  </TipWrap>
);

const Sep = () => <div className="w-px h-5 bg-[#dfe3e7] mx-1" />;

export const Workbench: React.FC<Props> = ({
  mode,
  vendor,
  topology,
  onTopologyChange,
  onSwitchMode,
  onVendorChange: _onVendorChange,
  onOpenCheatSheet: _onOpenCheatSheet,
  labs,
  labPacks,
  activePackId,
  onSelectPack,
  activeLab,
  passedLabIds,
  onSelectLab,
  onResetLab,
  onLabPassed,
}) => {
  const sandbox = mode === 'sandbox';
  const effectiveVendor: VendorMode = sandbox ? 'h3c' : vendor;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const zRef = useRef(100);

  const [viewport, setViewport] = useState<Viewport>({ x: 40, y: 30, scale: 1 });
  const [settings, setSettings] = useState<NetlabSettings>(loadSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const updateSettings = (patch: Partial<NetlabSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };
  const showGrid = settings.showGrid;
  const showIfLabels = settings.showIfLabels;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [panMode, setPanMode] = useState(false);
  const showDeviceNames = settings.showDeviceNames;
  const [placingAnnotation, setPlacingAnnotation] = useState<'text' | 'rect' | 'ellipse' | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const historyRef = useRef<{ past: Topology[]; future: Topology[] }>({ past: [], future: [] });
  const clipboardRef = useRef<{ devices: Device[]; links: Link[] } | null>(null);
  const [closePrompt, setClosePrompt] = useState<{ kind: 'exit' } | { kind: 'window'; id: string } | null>(null);
  const [dockTab, setDockTab] = useState<'main' | 'inspect' | 'capture'>(() =>
    mode === 'lab' ? 'inspect' : 'main'
  );
  const [labPanelOpen, setLabPanelOpen] = useState<boolean>(true);
  const [captureLinks, setCaptureLinks] = useState<Set<string>>(new Set());
  const [packets, setPackets] = useState<CapturedPacket[]>([]);
  const [selectedPacketId, setSelectedPacketId] = useState<number | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [sessions, setSessions] = useState<Record<string, CliSessionState>>({});
  const [logs, setLogs] = useState<Record<string, TerminalLogEntry[]>>({});
  const [windows, setWindows] = useState<TerminalWindowState[]>([]);
  const [bootingIds, setBootingIds] = useState<Set<string>>(new Set());

  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; items: MenuItem[]; deviceId?: string; linkId?: string } | null>(null);
  const [flyout, setFlyout] = useState<{ kind: string; top: number } | null>(null);
  const [placingType, setPlacingType] = useState<DeviceType | null>(null);
  const [placingModel, setPlacingModel] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState(false);
  const [pendingSource, setPendingSource] = useState<{ deviceId: string; ifName: string } | null>(null);
  const [portPicker, setPortPicker] = useState<{ deviceId: string; x: number; y: number; stage: 'source' | 'target' } | null>(null);
  const [configDeviceId, setConfigDeviceId] = useState<string | null>(null);
  const [renameDeviceId, setRenameDeviceId] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{ type: DeviceType; model: string | null; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastPing, setLastPing] = useState<PingResult | null>(null);
  const [flashLinkIds, setFlashLinkIds] = useState<Set<string>>(new Set());

  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const networkState = useMemo(() => computeNetworkState(topology), [topology]);
  const devices = useMemo(() => Object.values(topology.devices), [topology.devices]);
  const devicesRef = useRef(devices);
  devicesRef.current = devices;
  const bootTimersRef = useRef<Map<string, number>>(new Map());

  if (sandbox && savedBaselineJson === null) savedBaselineJson = JSON.stringify(topology);
  const topologyJson = useMemo(() => JSON.stringify(topology), [topology]);
  const dirty = sandbox && savedBaselineJson !== null && topologyJson !== savedBaselineJson;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const labChecks: LabCheckResult[] = useMemo(() => {
    if (!activeLab || sandbox) return [];
    return activeLab.checks.map((c) => ({ ...c, passed: c.verify(topology, networkState) }));
  }, [activeLab, sandbox, topology, networkState]);
  const allPassed = !sandbox && labChecks.length > 0 && labChecks.every((c) => c.passed);

  useEffect(() => {
    if (allPassed && activeLab && onLabPassed) onLabPassed(activeLab.id);
  }, [allPassed, activeLab, onLabPassed]);

  // keep selection valid
  useEffect(() => {
    if (selectedDeviceId && !topology.devices[selectedDeviceId]) setSelectedDeviceId(null);
    setSelectedIds((prev) => {
      const next = new Set(Array.from(prev).filter((i) => topology.devices[i]));
      return next.size === prev.size ? prev : next;
    });
  }, [topology.devices, selectedDeviceId]);

  /** Clicking a device (canvas or status list) opens its inspector, old-version habit.
   *  Ctrl / Shift + click toggles membership of the multi-selection (HCL / eNSP habit). */
  const selectDevice = (id: string | null, additive = false) => {
    setSelectedAnnotationId(null);
    if (!id) {
      setSelectedIds(new Set());
      setSelectedDeviceId(null);
      setSelectedLinkId(null);
      return;
    }
    const removing = additive && selectedIds.has(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (additive) {
        if (removing) next.delete(id);
        else next.add(id);
      } else {
        next.clear();
        next.add(id);
      }
      return next;
    });
    setSelectedDeviceId(removing ? null : id);
    setSelectedLinkId(null);
    if (!removing) setDockTab('inspect');
  };

  /** Marquee result: replace or union the selection. */
  const selectDevices = (ids: string[], additive: boolean) => {
    setSelectedAnnotationId(null);
    setSelectedIds((prev) => {
      const next = additive ? new Set(prev) : new Set<string>();
      ids.forEach((i) => next.add(i));
      return next;
    });
    setSelectedDeviceId(ids.length ? ids[ids.length - 1] : null);
    setSelectedLinkId(null);
    if (ids.length) setDockTab('inspect');
  };

  const selectLink = (id: string | null) => {
    setSelectedLinkId(id);
    if (id) {
      setSelectedIds(new Set());
      setSelectedDeviceId(null);
      setSelectedAnnotationId(null);
    }
  };

  const selectAnnotation = (id: string | null) => {
    setSelectedAnnotationId(id);
    if (id) {
      setSelectedIds(new Set());
      setSelectedDeviceId(null);
      setSelectedLinkId(null);
    }
  };

  /* ---------- annotations (HCL workbench drawing habit) ---------- */

  const placeAnnotation = (kind: 'text' | 'rect' | 'ellipse', x: number, y: number) => {
    const ann: Annotation = {
      id: nextId('ann'),
      kind,
      x: Math.round(x),
      y: Math.round(y),
      w: kind === 'text' ? 120 : 160,
      h: kind === 'text' ? 28 : 90,
      text: kind === 'text' ? '注释' : undefined,
    };
    commit((prev) => ({ ...prev, annotations: [...(prev.annotations || []), ann] }));
    setPlacingAnnotation(null);
    setSelectedAnnotationId(ann.id);
    if (kind === 'text') setEditingAnnotationId(ann.id);
  };

  const moveAnnotation = (id: string, x: number, y: number) => {
    onTopologyChange((prev) => ({
      ...prev,
      annotations: (prev.annotations || []).map((a) => (a.id === id ? { ...a, x, y } : a)),
    }));
  };

  const editAnnotationText = (id: string) => {
    const a = (topology.annotations || []).find((x) => x.id === id);
    if (!a) return;
    setEditingAnnotationId(id);
  };

  const commitAnnotationText = (id: string, text: string) => {
    setEditingAnnotationId((cur) => (cur === id ? null : cur));
    const value = text.trim();
    commit((prev) => ({
      ...prev,
      annotations: (prev.annotations || []).map((x) =>
        x.id === id ? { ...x, text: value || x.text || '注释' } : x,
      ),
    }));
  };

  const cancelAnnotationEdit = () => setEditingAnnotationId(null);

  /** HCL habit: workbench screenshot exported as PNG. */
  const exportPng = () => {
    const devs = Object.values(topology.devices);
    const anns = topology.annotations || [];
    if (!devs.length && !anns.length) {
      showToast('画布为空，无可截图内容');
      return;
    }
    const xs = [...devs.map((d) => d.x), ...anns.map((a) => a.x)];
    const ys = [...devs.map((d) => d.y), ...anns.map((a) => a.y)];
    const minX = Math.min(...xs) - 140;
    const maxX = Math.max(...xs) + 140;
    const minY = Math.min(...ys) - 110;
    const maxY = Math.max(...ys) + 110;
    const scale = 2;
    const cv = document.createElement('canvas');
    cv.width = (maxX - minX) * scale;
    cv.height = (maxY - minY) * scale;
    const g = cv.getContext('2d');
    if (!g) return;
    g.scale(scale, scale);
    g.translate(-minX, -minY);
    g.fillStyle = '#ffffff';
    g.fillRect(minX, minY, maxX - minX, maxY - minY);
    g.strokeStyle = '#8a9199';
    g.lineWidth = 1.6;
    for (const l of topology.links) {
      const a = topology.devices[l.fromDeviceId];
      const b = topology.devices[l.toDeviceId];
      if (!a || !b) continue;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    for (const a of anns) {
      g.strokeStyle = '#8a9199';
      g.lineWidth = 2;
      if (a.kind === 'text') {
        g.fillStyle = '#3c4043';
        g.font = '13px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(a.text || '', a.x, a.y);
      } else if (a.kind === 'rect') {
        g.strokeRect(a.x - a.w / 2, a.y - a.h / 2, a.w, a.h);
      } else {
        g.beginPath();
        g.ellipse(a.x, a.y, a.w / 2, a.h / 2, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    for (const d of devs) {
      g.fillStyle = '#eaf3fd';
      g.strokeStyle = '#1e88e5';
      g.lineWidth = 1.5;
      const w = 64;
      const h = 44;
      g.beginPath();
      g.roundRect(d.x - w / 2, d.y - h / 2, w, h, 8);
      g.fill();
      g.stroke();
      g.fillStyle = d.running !== false ? '#58b947' : '#c6cbd1';
      g.beginPath();
      g.arc(d.x + w / 2 - 8, d.y - h / 2 + 8, 3.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#3c4043';
      g.font = '12px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(d.name, d.x, d.y + h / 2 + 6);
    }
    const url = cv.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netlab-topology.png';
    a.click();
    showToast('工作区截图已导出为 PNG');
  };

  /* ---------- undo / redo / clipboard / batch ops ---------- */

  const pushHistory = (prev: Topology) => {
    const h = historyRef.current;
    h.past.push(prev);
    if (h.past.length > 60) h.past.shift();
    h.future = [];
  };

  const commit = (updater: Topology | ((prev: Topology) => Topology)) => {
    pushHistory(topology);
    onTopologyChange(updater);
  };

  const undo = () => {
    const h = historyRef.current;
    if (!h.past.length) {
      showToast('没有可撤销的操作');
      return;
    }
    h.future.push(topology);
    onTopologyChange(h.past.pop()!);
    showToast('已撤销');
  };

  const redo = () => {
    const h = historyRef.current;
    if (!h.future.length) {
      showToast('没有可重做的操作');
      return;
    }
    h.past.push(topology);
    onTopologyChange(h.future.pop()!);
    showToast('已重做');
  };

  const deleteSelection = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length && !selectedLinkId && !selectedAnnotationId) return;
    const linkCount = topology.links.filter(
      (l) => l.id === selectedLinkId || ids.includes(l.fromDeviceId) || ids.includes(l.toDeviceId),
    ).length;
    const parts = [
      ids.length ? `${ids.length} 台设备` : '',
      linkCount ? `${linkCount} 条连线` : '',
      selectedAnnotationId ? '1 个注释' : '',
    ].filter(Boolean).join('、');
    if (!window.confirm(`删除${parts}？可用撤销恢复。`)) return;
    commit((prev) => {
      const nextDevs = { ...prev.devices };
      ids.forEach((i) => delete nextDevs[i]);
      return {
        devices: nextDevs,
        links: prev.links.filter(
          (l) => l.id !== selectedLinkId && !ids.includes(l.fromDeviceId) && !ids.includes(l.toDeviceId),
        ),
        annotations: (prev.annotations || []).filter((a) => a.id !== selectedAnnotationId),
      };
    });
    setWindows((prev) => prev.filter((w) => !ids.includes(w.deviceId)));
    setSelectedIds(new Set());
    setSelectedDeviceId(null);
    setSelectedLinkId(null);
    setSelectedAnnotationId(null);
    showToast(
      selectedAnnotationId && !ids.length && !selectedLinkId
        ? '已删除注释'
        : `已删除 ${ids.length ? `${ids.length} 台设备` : ''}${ids.length && selectedLinkId ? ' 和 ' : ''}${selectedLinkId ? '1 条连线' : ''}`,
    );
  };

  const copySelection = (cut: boolean) => {
    const ids = Array.from(selectedIds);
    if (!ids.length) {
      showToast('先选中设备：单击 / Ctrl+单击 / 空白处框选');
      return;
    }
    const clipDevices = ids
      .map((i) => topology.devices[i])
      .filter(Boolean)
      .map((d) => JSON.parse(JSON.stringify(d)) as Device);
    const clipLinks = topology.links
      .filter((l) => ids.includes(l.fromDeviceId) && ids.includes(l.toDeviceId))
      .map((l) => JSON.parse(JSON.stringify(l)) as Link);
    clipboardRef.current = { devices: clipDevices, links: clipLinks };
    if (cut) deleteSelection();
    showToast(`已${cut ? '剪切' : '复制'} ${clipDevices.length} 台设备${clipLinks.length ? `（含 ${clipLinks.length} 条内部连线）` : ''}`);
  };

  const pasteClipboard = () => {
    const clip = clipboardRef.current;
    if (!clip || !clip.devices.length) {
      showToast('剪贴板为空');
      return;
    }
    const idMap = new Map<string, string>();
    const newDevices: Device[] = clip.devices.map((d) => {
      const id = nextId(d.type);
      idMap.set(d.id, id);
      return { ...d, id, name: uniqueName(d.type, d.model), x: d.x + 60, y: d.y + 60 };
    });
    const newLinks: Link[] = clip.links.map((l) => ({
      ...l,
      id: nextId('link'),
      fromDeviceId: idMap.get(l.fromDeviceId)!,
      toDeviceId: idMap.get(l.toDeviceId)!,
    }));
    commit((prev) => ({
      devices: { ...prev.devices, ...Object.fromEntries(newDevices.map((d) => [d.id, d])) },
      links: [...prev.links, ...newLinks],
    }));
    const ids = newDevices.map((d) => d.id);
    setSelectedIds(new Set(ids));
    setSelectedDeviceId(ids[ids.length - 1]);
    showToast(`已粘贴 ${ids.length} 台设备`);
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((v) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, v ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  /* ---------- inspector edits ---------- */

  const validIp = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every((n) => Number(n) <= 255);

  const setInterfaceIp = (id: string, ifName: string, ip: string, mask: string) => {
    if (ip && (!validIp(ip) || !validIp(mask))) {
      showToast('IP / 掩码格式不正确');
      return;
    }
    if (!ip && mask) {
      showToast('清空 IP 时掩码也需清空');
      return;
    }
    commit((prev) => {
      const d = prev.devices[id];
      const iface = d?.interfaces[ifName];
      if (!d || !iface) return prev;
      const nextIf = { ...iface, ip: ip || undefined, mask: ip ? mask : undefined };
      const nextDev = { ...d, interfaces: { ...d.interfaces, [ifName]: nextIf } };
      if (d.type === 'pc' && ifName === 'Eth0') {
        nextDev.pcConfig = { ip: ip || '', mask: ip ? mask : '', gateway: d.pcConfig?.gateway || '' };
      }
      return { ...prev, devices: { ...prev.devices, [id]: nextDev } };
    });
    showToast(`${topology.devices[id]?.name} ${ifName} 地址已应用`);
  };

  const toggleInterfaceAdmin = (id: string, ifName: string) => {
    commit((prev) => {
      const d = prev.devices[id];
      const iface = d?.interfaces[ifName];
      if (!d || !iface) return prev;
      return {
        ...prev,
        devices: { ...prev.devices, [id]: { ...d, interfaces: { ...d.interfaces, [ifName]: { ...iface, adminUp: !iface.adminUp } } } },
      };
    });
  };

  const setPcConfig = (id: string, ip: string, mask: string, gateway: string) => {
    if (ip && (!validIp(ip) || !validIp(mask))) {
      showToast('IP / 掩码格式不正确');
      return;
    }
    if (gateway && !validIp(gateway)) {
      showToast('网关格式不正确');
      return;
    }
    commit((prev) => {
      const d = prev.devices[id];
      if (!d) return prev;
      const eth = d.interfaces['Eth0'];
      const interfaces = eth
        ? { ...d.interfaces, Eth0: { ...eth, ip: ip || undefined, mask: ip ? mask : undefined } }
        : d.interfaces;
      return { ...prev, devices: { ...prev.devices, [id]: { ...d, pcConfig: { ip, mask, gateway }, interfaces } } };
    });
    showToast(`${topology.devices[id]?.name} 地址配置已应用`);
  };

  /* ---------- viewport helpers ---------- */

  const fitView = useCallback((devs?: typeof devices) => {
    const devices = Array.isArray(devs) ? devs : devicesRef.current;
    const el = containerRef.current;
    if (!el || devices.length === 0) {
      setViewport({ x: 40, y: 30, scale: 1 });
      return;
    }
    const xs = devices.map((d) => d.x);
    const ys = devices.map((d) => d.y);
    const minX = Math.min(...xs) - 90;
    const maxX = Math.max(...xs) + 90;
    const minY = Math.min(...ys) - 80;
    const maxY = Math.max(...ys) + 90;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const scale = Math.min(1.25, Math.max(0.35, Math.min(cw / (maxX - minX), ch / (maxY - minY))));
    setViewport({
      scale,
      x: (cw - (maxX - minX) * scale) / 2 - minX * scale,
      y: (ch - (maxY - minY) * scale) / 2 - minY * scale,
    });
  }, []);

  // auto-fit once on mount
  useEffect(() => {
    const t = requestAnimationFrame(() => fitView());
    return () => cancelAnimationFrame(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const next = Math.min(2.5, Math.max(0.35, viewport.scale * factor));
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    setViewport({
      scale: next,
      x: cx - ((cx - viewport.x) / viewport.scale) * next,
      y: cy - ((cy - viewport.y) / viewport.scale) * next,
    });
  };

  /* ---------- device power ---------- */

  const startDevice = (id: string) => {
    const dev = topology.devices[id];
    if (!dev || dev.running !== false || bootingIds.has(id)) return;
    setBootingIds((prev) => new Set(prev).add(id));
    const timer = window.setTimeout(() => {
      bootTimersRef.current.delete(id);
      onTopologyChange((prev) => {
        const d = prev.devices[id];
        if (!d) return prev;
        return { ...prev, devices: { ...prev.devices, [id]: { ...d, running: true, bootedAt: Date.now() } } };
      });
      setBootingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 700);
    bootTimersRef.current.set(id, timer);
  };

  const cancelBoot = (id: string) => {
    const t = bootTimersRef.current.get(id);
    if (t !== undefined) { window.clearTimeout(t); bootTimersRef.current.delete(id); }
    setBootingIds((prev) => { const n = new Set(prev); n.delete(id); return n; });
  };

  const stopDevice = (id: string) => {
    cancelBoot(id);
    setWindows((prev) => prev.filter((w) => w.deviceId !== id));
    onTopologyChange((prev) => {
      const d = prev.devices[id];
      if (!d) return prev;
      return { ...prev, devices: { ...prev.devices, [id]: { ...d, running: false, bootedAt: undefined } } };
    });
  };

  const startAll = () => {
    devices.filter((d) => d.running === false).forEach((d) => startDevice(d.id));
    showToast('正在启动全部设备…');
  };

  const stopAll = () => {
    for (const t of bootTimersRef.current.values()) window.clearTimeout(t);
    bootTimersRef.current.clear();
    setBootingIds(new Set());
    setWindows([]);
    onTopologyChange((prev) => ({
      ...prev,
      devices: Object.fromEntries(Object.entries(prev.devices).map(([k, d]) => [k, { ...d, running: false, bootedAt: undefined }])),
    }));
    showToast('已停止全部设备');
  };

  /* ---------- terminal windows ---------- */

  const openTerminal = (id: string) => {
    const dev = topology.devices[id];
    if (!dev) return;
    if (dev.running === false) {
      showToast(`${dev.name} 未启动，请先右键选择“启动”`);
      return;
    }
    setWindows((prev) => {
      const existing = prev.find((w) => w.deviceId === id);
      zRef.current += 1;
      if (existing) {
        return prev.map((w) => (w.deviceId === id ? { ...w, minimized: false, z: zRef.current } : w));
      }
      const n = prev.length;
      return [
        ...prev,
        { deviceId: id, x: 80 + (n % 8) * 34, y: 60 + (n % 8) * 30, w: Math.min(620, window.innerWidth - 32), h: Math.min(380, window.innerHeight - 32), z: zRef.current, minimized: false },
      ];
    });
  };

  const closeWindow = (id: string) => setWindows((prev) => prev.filter((w) => w.deviceId !== id));
  const requestCloseWindow = (id: string) => closeWindow(id);
  const minimizeWindow = (id: string) => setWindows((prev) => prev.map((w) => (w.deviceId === id ? { ...w, minimized: true } : w)));
  const focusWindow = (id: string) => {
    zRef.current += 1;
    setWindows((prev) => prev.map((w) => (w.deviceId === id ? { ...w, z: zRef.current } : w)));
  };
  const moveWindow = (id: string, x: number, y: number) =>
    setWindows((prev) => prev.map((w) => (w.deviceId === id ? { ...w, x, y } : w)));
  const resizeWindow = (id: string, w: number, h: number) =>
    setWindows((prev) => prev.map((win) => (win.deviceId === id ? { ...win, w, h } : win)));

  /* ---------- CLI ---------- */

  const getSession = (id: string): CliSessionState => sessions[id] ?? createInitialSession();

  const handleExecute = (deviceId: string, command: string) => {
    const dev = topology.devices[deviceId];
    if (!dev) return;
    if (dev.running === false) { showToast(`${dev.name} 已停机，无法执行命令`); return; }
    const cur = getSession(deviceId);
    const promptBefore = getCliPrompt(dev, cur, effectiveVendor);
    const res = executeCliCommand(command, topology, deviceId, cur, effectiveVendor);

    if (res.clearScreen) {
      setLogs((prev) => ({ ...prev, [deviceId]: [] }));
      setSessions((prev) => ({ ...prev, [deviceId]: res.session }));
      return;
    }

    if (res.topology !== topology) pushHistory(topology);
    onTopologyChange(res.topology);
    setSessions((prev) => ({ ...prev, [deviceId]: res.session }));
    if (command.trim()) {
      const limit = settingsRef.current.termLogLimit;
      setLogs((prev) => {
        const list = [
          ...(prev[deviceId] || []),
          { id: nextId('log'), prompt: promptBefore, command, lines: res.lines },
        ];
        return { ...prev, [deviceId]: limit > 0 ? list.slice(-limit) : list };
      });
    }
    if (res.pingResult) {
      setLastPing(res.pingResult);
      const ids = new Set(res.pingResult.hops.map((h) => h.linkId).filter(Boolean) as string[]);
      setFlashLinkIds(ids);
      window.setTimeout(() => setFlashLinkIds(new Set()), 1800);
      if (captureLinks.size) {
        const pk = buildPingPackets(res.pingResult, res.topology, linkLabelOf, packets.length ? packets[packets.length - 1].timeMs + 20 : 0);
        const kept = pk.filter((p) => captureLinks.has(p.linkId));
        if (kept.length) setPackets((prev) => [...prev, ...kept].slice(-2000));
      }
    }
    if (dev.type === 'sta' && command.trim().startsWith('ipconfig dhcp') && captureLinks.has(`wlan-${deviceId}`)) {
      const st = computeNetworkState(res.topology);
      const lease = st.dhcpLeases[deviceId];
      const assoc = st.wireless[deviceId];
      if (lease && assoc) {
        const pk = buildDhcpPackets(
          deviceId, dev.name, topology.devices[assoc.apId]?.name || 'AP', lease,
          lease.gateway || '0.0.0.0', `wlan-${deviceId}`,
          packets.length ? packets[packets.length - 1].timeMs + 20 : 0,
        );
        setPackets((prev) => [...prev, ...pk].slice(-2000));
      }
    }
    if (res.triggerSave) showToast(`${dev.name} 配置已保存`);
  };

  /* ---------- topology edits ---------- */

  const moveDevice = (id: string, x: number, y: number) => {
    onTopologyChange((prev) => {
      const d = prev.devices[id];
      if (!d) return prev;
      const dx = x - d.x;
      const dy = y - d.y;
      const group = selectedIds.has(id) && selectedIds.size > 1;
      const nextDevs = { ...prev.devices };
      for (const [k, dev] of Object.entries(nextDevs)) {
        if (k === id || (group && selectedIds.has(k))) nextDevs[k] = { ...dev, x: dev.x + dx, y: dev.y + dy };
      }
      return { ...prev, devices: nextDevs };
    });
  };

  const uniqueName = (type: DeviceType, model?: string | null): string => {
    const spec = getModelSpec(type, model ?? undefined);
    const existing = new Set(devices.map((d) => d.name));
    let i = devices.filter((d) => getModelSpec(d.type, d.model).model === spec.model).length + 1;
    let name = getHclDeviceName(type, i, spec.model);
    while (existing.has(name)) {
      i += 1;
      name = getHclDeviceName(type, i, spec.model);
    }
    return name;
  };

  const addDevice = (type: DeviceType, model: string | null, x: number, y: number) => {
    const id = nextId(type);
    const name = sandbox ? uniqueName(type, model) : getHclDeviceName(type, 1, model ?? undefined);
    let px = Math.round(x);
    let py = Math.round(y);
    // nudge the drop point off existing devices and links so new tiles never bury them
    const overlaps = (ox: number, oy: number) =>
      Object.values(topology.devices).some((d) => Math.abs(d.x - ox) < 76 && Math.abs(d.y - oy) < 64) ||
      topology.links.some((l) => {
        const a = topology.devices[l.fromDeviceId];
        const b = topology.devices[l.toDeviceId];
        if (!a || !b) return false;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((ox - a.x) * dx + (oy - a.y) * dy) / len2));
        return Math.hypot(ox - (a.x + dx * t), oy - (a.y + dy * t)) < 26;
      });
    for (let i = 0; i < 8 && overlaps(px, py); i++) py += 72;
    const dev = createDevice(id, type, name, px, py, model ?? undefined);
    dev.running = false;
    commit((prev) => ({ ...prev, devices: { ...prev.devices, [id]: dev } }));
    setSelectedIds(new Set([id]));
    setSelectedDeviceId(id);
    return dev;
  };

  const dropDevice = (type: DeviceType, model: string | null, clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (clientX - rect.left - viewport.x) / viewport.scale;
    const y = (clientY - rect.top - viewport.y) / viewport.scale;
    const dev = addDevice(type, model, x, y);
    showToast(`已添加 ${dev.name}（停止状态，右键启动）`);
  };

  const startPlacing = (type: DeviceType, model: string | null) => {
    setConnectMode(false);
    setPendingSource(null);
    setFlyout(null);
    setPlacingType(type);
    setPlacingModel(model);
  };

  const deleteDevice = (id: string) => {
    const dev = topology.devices[id];
    const linkCount = topology.links.filter((l) => l.fromDeviceId === id || l.toDeviceId === id).length;
    if (!window.confirm(`删除设备 ${dev?.name ?? id}${linkCount ? ` 及其 ${linkCount} 条连线` : ''}？可用撤销恢复。`)) return;
    commit((prev) => {
      const nextDevs = { ...prev.devices };
      delete nextDevs[id];
      return {
        devices: nextDevs,
        links: prev.links.filter((l) => l.fromDeviceId !== id && l.toDeviceId !== id),
      };
    });
    closeWindow(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setSelectedLinkId(null);
    showToast('已删除设备');
  };

  const deleteLink = (id: string) => {
    const l = topology.links.find((x) => x.id === id);
    const a = l && topology.devices[l.fromDeviceId];
    const b = l && topology.devices[l.toDeviceId];
    if (!window.confirm(`删除连线 ${a?.name ?? '?'} ↔ ${b?.name ?? '?'}？可用撤销恢复。`)) return;
    commit((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }));
    setSelectedLinkId((cur) => (cur === id ? null : cur));
    showToast('已删除连线');
  };

  const usedPortsOf = (deviceId: string): Set<string> => {
    const s = new Set<string>();
    for (const l of topology.links) {
      if (l.fromDeviceId === deviceId) s.add(l.fromIf);
      if (l.toDeviceId === deviceId) s.add(l.toIf);
    }
    return s;
  };

  /* ---------- connection workflow ---------- */

  const enterConnect = (sourceId?: string) => {
    setPlacingType(null);
    setConnectMode(true);
    setPendingSource(null);
    if (sourceId) {
      const rect = containerRef.current?.getBoundingClientRect();
      const d = topology.devices[sourceId];
      if (rect && d) {
        setPortPicker({
          deviceId: sourceId,
          x: rect.left + d.x * viewport.scale + viewport.x + 30,
          y: rect.top + d.y * viewport.scale + viewport.y,
          stage: 'source',
        });
      }
    }
  };

  const cancelInteraction = () => {
    setPlacingType(null);
    setPlacingModel(null);
    setPlacingAnnotation(null);
    setConnectMode(false);
    setPendingSource(null);
    setPortPicker(null);
    setCtxMenu(null);
    setFlyout(null);
  };

  const handleConnectClickDevice = (id: string, x: number, y: number) => {
    if (pendingSource && pendingSource.deviceId === id) {
      showToast('不能将设备连接到自身');
      return;
    }
    setPortPicker({ deviceId: id, x: x + 16, y, stage: pendingSource ? 'target' : 'source' });
  };

  const handlePickPort = (ifName: string) => {
    if (!portPicker) return;
    if (portPicker.stage === 'source') {
      setPendingSource({ deviceId: portPicker.deviceId, ifName });
    } else if (pendingSource) {
      const link = {
        id: nextId('link'),
        fromDeviceId: pendingSource.deviceId,
        fromIf: pendingSource.ifName,
        toDeviceId: portPicker.deviceId,
        toIf: ifName,
      };
      commit((prev) => ({ ...prev, links: [...prev.links, link] }));
      const a = topology.devices[pendingSource.deviceId];
      const b = topology.devices[portPicker.deviceId];
      showToast(
        `已连接 ${a?.name} (${formatIfShort(pendingSource.ifName, effectiveVendor)}) ↔ ${b?.name} (${formatIfShort(ifName, effectiveVendor)})`
      );
      setConnectMode(false);
      setPendingSource(null);
    }
    setPortPicker(null);
  };

  /* ---------- capture (HCL 抓包 habit, simulated) ---------- */

  const linkLabelOf = (linkId: string): string => {
    if (linkId.startsWith('wlan-')) {
      const staId = linkId.slice(5);
      const sta = topology.devices[staId];
      const apId = networkState.wireless[staId]?.apId;
      return `${sta?.name || staId} ⇄ ${topology.devices[apId || '']?.name || 'AP'}（无线关联）`;
    }
    const l = topology.links.find((x) => x.id === linkId);
    if (!l) return linkId;
    return `${topology.devices[l.fromDeviceId]?.name || '?'} ↔ ${topology.devices[l.toDeviceId]?.name || '?'}`;
  };

  const toggleCapture = (linkId: string) => {
    setCaptureLinks((prev) => {
      const next = new Set(prev);
      if (next.has(linkId)) next.delete(linkId);
      else next.add(linkId);
      return next;
    });
    if (!captureLinks.has(linkId)) {
      setDockTab('capture');
      showToast(`开始抓包：${linkLabelOf(linkId)}（模拟报文）`);
    } else {
      showToast(`停止抓包：${linkLabelOf(linkId)}`);
    }
  };

  const exportPcap = () => {
    if (!packets.length) return;
    const buf = writePcap(packets);
    const blob = new Blob([new Uint8Array(buf)], { type: 'application/vnd.tcpdump.pcap' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netlab-capture.pcap';
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 pcap，可用 Wireshark 打开');
  };

  const clearPackets = () => {
    setPackets([]);
    setSelectedPacketId(null);
    resetCaptureSeq();
  };

  /* ---------- context menus ---------- */

  const openDeviceMenu = (id: string, x: number, y: number) => {
    const dev = topology.devices[id];
    if (!dev) return;
    setSelectedDeviceId(id);
    const running = dev.running !== false;
    const booting = bootingIds.has(id);
    const items: MenuItem[] = [];
    if (sandbox) {
      if (booting) {
        items.push({ key: 'booting', label: '启动中…', disabled: true, icon: <Play className="w-3.5 h-3.5" /> });
      } else if (running) {
        items.push({ key: 'stop', label: '停止', icon: <Square className="w-3.5 h-3.5 text-[#1e88e5]" /> });
        items.push({ key: 'terminal', label: '启动命令行终端', icon: <TerminalSquare className="w-3.5 h-3.5" /> });
      } else {
        items.push({ key: 'start', label: '启动', icon: <Play className="w-3.5 h-3.5 text-[#2e9e44]" /> });
      }
      items.push({ key: 'config', label: '配置', icon: <Settings className="w-3.5 h-3.5" /> });
      items.push({ key: 'connect', label: '连线', icon: <Link2 className="w-3.5 h-3.5" /> });
      items.push({ key: 'rename', label: '重命名', icon: <Pencil className="w-3.5 h-3.5" /> });
      if (dev.type === 'sta' && networkState.wireless[id]) {
        items.push({
          key: 'capture-wlan',
          label: captureLinks.has(`wlan-${id}`) ? '停止抓包无线关联' : '抓包无线关联',
          icon: <TerminalSquare className="w-3.5 h-3.5" />,
        });
      }
      items.push({ separator: true, key: 'sep' });
      items.push({ key: 'delete', label: '删除', danger: true, icon: <Trash2 className="w-3.5 h-3.5" /> });
    } else {
      items.push({ key: 'terminal', label: '启动命令行终端', icon: <TerminalSquare className="w-3.5 h-3.5" /> });
      items.push({ key: 'config', label: '配置', icon: <Settings className="w-3.5 h-3.5" /> });
    }
    setCtxMenu({ x, y, items, deviceId: id });
  };

  const handleMenuPick = (key: string) => {
    if (!ctxMenu) return;
    const id = ctxMenu.deviceId;
    if (ctxMenu.linkId) {
      if (key === 'delete-link') deleteLink(ctxMenu.linkId);
      else if (key === 'capture-link') toggleCapture(ctxMenu.linkId);
      else if (key === 'fault-link') {
        const l = topology.links.find((x) => x.id === ctxMenu.linkId);
        commit((prev) => ({ ...prev, links: prev.links.map((x) => x.id === ctxMenu.linkId ? { ...x, down: !x.down } : x) }));
        showToast(l?.down ? '链路已恢复' : '故障注入：链路已断开（右键可恢复）');
      }
      return;
    }
    if (!id) return;
    switch (key) {
      case 'start': startDevice(id); break;
      case 'stop': stopDevice(id); break;
      case 'terminal': openTerminal(id); break;
      case 'config': setConfigDeviceId(id); break;
      case 'connect': enterConnect(id); break;
      case 'rename': setRenameDeviceId(id); break;
      case 'delete': deleteDevice(id); break;
      case 'capture-wlan': toggleCapture(`wlan-${id}`); break;
    }
  };

  /* ---------- project ops ---------- */

  const newProject = () => {
    if (devices.length > 0 && !window.confirm('新建工程将清空当前工作台，未导出的拓扑会丢失。继续？')) return;
    onTopologyChange({ devices: {}, links: [] });
    historyRef.current = { past: [], future: [] };
    setSelectedIds(new Set());
    setSelectedDeviceId(null);
    setSelectedLinkId(null);
    setWindows([]);
    setSessions({});
    setLogs({});
    setLastPing(null);
    showToast('已新建空白工程');
  };

  const exportProject = () => {
    const blob = new Blob([JSON.stringify(topology, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netlab-project.json';
    a.click();
    URL.revokeObjectURL(url);
    savedBaselineJson = JSON.stringify(topology);
    showToast('工程已导出为 JSON');
  };

  const importProject = (file: File) => {
    file.text().then((text) => {
      try {
        const parsed: unknown = JSON.parse(text);
        if (!isValidTopology(parsed)) throw new Error('bad shape');
        onTopologyChange(parsed);
        savedBaselineJson = JSON.stringify(parsed);
        historyRef.current = { past: [], future: [] };
        setSelectedIds(new Set());
        setSelectedDeviceId(null);
        setSelectedLinkId(null);
        setWindows([]);
        setSessions({});
        setLogs({});
        setLastPing(null);
        showToast('工程已导入');
        window.setTimeout(() => fitView(Object.values(parsed.devices)), 50);
      } catch {
        showToast('导入失败：不是有效的 NetLab 工程文件');
      }
    });
  };

  const loadPreset = (presetId: string) => {
    const preset = SANDBOX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const topo = preset.createTopology();
    // HCL habit: devices arrive stopped, named after their model
    const counters: Record<string, number> = {};
    const renamed: Topology['devices'] = {};
    for (const [id, d] of Object.entries(topo.devices)) {
      const key = getModelSpec(d.type, d.model).model;
      counters[key] = (counters[key] || 0) + 1;
      renamed[id] = { ...d, name: getHclDeviceName(d.type, counters[key], d.model), running: false };
    }
    onTopologyChange({ devices: renamed, links: topo.links });
    historyRef.current = { past: [], future: [] };
    setSelectedIds(new Set());
    setSelectedDeviceId(null);
    setSelectedLinkId(null);
    setWindows([]);
    setSessions({});
    setLogs({});
    setLastPing(null);
    showToast(`已加载示例：${preset.name}（设备需先启动）`);
    window.setTimeout(() => fitView(Object.values(renamed)), 50);
  };

  /* ---------- pointer drag from device flyout ---------- */

  const dragGhostRef = useRef(dragGhost);
  dragGhostRef.current = dragGhost;

  useEffect(() => {
    if (!dragGhost) return;
    const onMove = (e: PointerEvent) => {
      setDragGhost((g) => {
        if (!g) return g;
        const moved = g.moved || Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 4;
        return { ...g, x: e.clientX, y: e.clientY, moved };
      });
    };
    const onUp = (e: PointerEvent) => {
      const g = dragGhostRef.current;
      setDragGhost(null);
      if (!g || !g.moved) return;
      setFlyout(null);
      const rect = containerRef.current?.getBoundingClientRect();
      if (
        rect &&
        e.clientX >= rect.left && e.clientX <= rect.right &&
        e.clientY >= rect.top && e.clientY <= rect.bottom
      ) {
        dropDevice(g.type, g.model, e.clientX, e.clientY);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragGhost !== null]);

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key === 'Escape') {
        cancelInteraction();
        if (!typing) {
          setSelectedIds(new Set());
          setSelectedDeviceId(null);
          setSelectedLinkId(null);
          setSelectedAnnotationId(null);
        }
        return;
      }
      if (typing) return;
      if (ctxMenu || portPicker || configDeviceId || renameDeviceId || helpOpen || closePrompt || flyout) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'a') {
          e.preventDefault();
          if (sandbox) selectDevices(devices.map((d) => d.id), false);
          return;
        }
        if (k === 'z') {
          e.preventDefault();
          if (sandbox) (e.shiftKey ? redo() : undo());
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          if (sandbox) redo();
          return;
        }
        if (!sandbox) return;
        if (k === 's') { e.preventDefault(); exportProject(); return; }
        if (k === 'o') { e.preventDefault(); fileInputRef.current?.click(); return; }
        if (k === 'n') { e.preventDefault(); newProject(); return; }
        if (k === 'c') { e.preventDefault(); copySelection(false); return; }
        if (k === 'x') { e.preventDefault(); copySelection(true); return; }
        if (k === 'v') { e.preventDefault(); pasteClipboard(); return; }
        return;
      }
      if (e.key === 'Delete' && sandbox) {
        e.preventDefault();
        deleteSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sandbox, topology, devices, selectedIds, selectedLinkId, ctxMenu, portPicker, configDeviceId, renameDeviceId, helpOpen, closePrompt, flyout]);

  /* ---------- unsaved-canvas guards ---------- */

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current && !getBridge() && settingsRef.current.closeReminder) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const bridge = getBridge();
    if (!bridge) return;
    bridge.onRequestClose(() => {
      if (dirtyRef.current && settingsRef.current.closeReminder) setClosePrompt({ kind: 'exit' });
      else bridge.allowExit();
    });
  }, []);

  const proceedClose = () => {
    if (!closePrompt) return;
    if (closePrompt.kind === 'exit') getBridge()?.allowExit();
    else closeWindow(closePrompt.id);
    setClosePrompt(null);
  };

  /* ---------- render helpers ---------- */

  const minimizedWins = windows.filter((w) => w.minimized);
  const runningCount = devices.filter((d) => d.running !== false).length;

  const configDevice = configDeviceId ? topology.devices[configDeviceId] : null;
  const renameDevice = renameDeviceId ? topology.devices[renameDeviceId] : null;
  const pickerDevice = portPicker ? topology.devices[portPicker.deviceId] : null;

  const currentLabIndex = labs && activeLab ? labs.findIndex((l) => l.id === activeLab.id) : -1;
  const nextLab = labs && currentLabIndex >= 0 && currentLabIndex < labs.length - 1 ? labs[currentLabIndex + 1] : null;

  return (
    <div className="relative h-full min-w-[860px] flex flex-col bg-[#e9ebee] text-[#2f3437] select-none">
      {/* Title bar */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 bg-[#f5f6f8] border-b border-[#d3d7dc]">
        <div className="flex items-center gap-2 text-[12.5px] text-[#3c4043]">
          {!getBridge() && (
            <svg width="18" height="18" viewBox="0 0 512 512" className="shrink-0">
              <rect width="512" height="512" rx="75" fill="#2e3a46" />
              <circle cx="256" cy="256" r="146" fill="none" stroke="#35c04a" strokeWidth="45" />
              <g stroke="#35c04a" strokeWidth="45" strokeLinecap="round" strokeLinejoin="round" fill="none">
                <path d="M256 212.5V76M256 299.5V436M212.5 256H76M299.5 256H436" />
                <path d="M206 126L256 76L306 126M206 386L256 436L306 386M126 206L76 256L126 306M386 206L436 256L386 306" />
              </g>
            </svg>
          )}
          <span className="font-medium">NetLab 数通实验室</span>
        </div>
        <div className="flex items-center gap-1.5">
          {/* 暂以华三 Comware 为标准，华为 eNSP 入口先隐藏 */}
          <button
            className="flex items-center gap-1 px-2 py-[3px] rounded border border-[#d3d7dc] bg-white text-[11.5px] text-[#3c4043] hover:bg-[#f2f4f6]"
            onClick={() => onSwitchMode(sandbox ? 'lab' : 'sandbox')}
          >
            <ArrowLeftRight className="w-3 h-3 text-[#8a9199]" />
            {sandbox ? '进入闯关实验' : '返回自由工作台'}
          </button>
          <TipWrap label="设置">
            <button
              className="w-6 h-6 flex items-center justify-center rounded text-[#5a6067] hover:bg-[#e8ebee]"
              aria-label="设置"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="w-4 h-4" />
            </button>
          </TipWrap>
          <TipWrap label="帮助">
            <button
              className="w-6 h-6 flex items-center justify-center rounded text-[#5a6067] hover:bg-[#e8ebee]"
              aria-label="帮助"
              onClick={() => setHelpOpen(true)}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </TipWrap>
        </div>
      </div>

      {/* Toolbar */}
      <div className="h-10 shrink-0 flex items-center px-2 gap-0.5 bg-[#fbfbfc] border-b border-[#d3d7dc] overflow-x-auto">
        {sandbox && (
          <>
            <ToolButton title="新建工程" onClick={newProject}><FilePlus2 className="w-4 h-4" /></ToolButton>
            <ToolButton title="打开工程（导入 JSON）" onClick={() => fileInputRef.current?.click()}><FolderOpen className="w-4 h-4" /></ToolButton>
            <ToolButton title="保存工程（导出 JSON，Ctrl+S）" onClick={exportProject}><Save className="w-4 h-4" /></ToolButton>
            <Sep />
            <ToolButton title="撤销 (Ctrl+Z)" onClick={undo}><Undo2 className="w-4 h-4" /></ToolButton>
            <ToolButton title="重做 (Ctrl+Shift+Z)" onClick={redo}><Redo2 className="w-4 h-4" /></ToolButton>
            <Sep />
          </>
        )}
        <ToolButton title="放大" onClick={() => zoomBy(1.2)}><ZoomIn className="w-4 h-4" /></ToolButton>
        <ToolButton title="缩小" onClick={() => zoomBy(1 / 1.2)}><ZoomOut className="w-4 h-4" /></ToolButton>
        <ToolButton title="适应画布" onClick={() => fitView()}><Maximize className="w-4 h-4" /></ToolButton>
        <ToolButton title="显示 / 隐藏网格" active={showGrid} onClick={() => updateSettings({ showGrid: !showGrid })}><Grid3X3 className="w-4 h-4" /></ToolButton>
        <ToolButton title="显示 / 隐藏接口名" active={showIfLabels} onClick={() => updateSettings({ showIfLabels: !showIfLabels })}><Tags className="w-4 h-4" /></ToolButton>
        <ToolButton title={showDeviceNames ? '隐藏设备名（HCL 显示控制）' : '显示设备名'} active={!showDeviceNames} onClick={() => updateSettings({ showDeviceNames: !showDeviceNames })}>
          {showDeviceNames ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </ToolButton>
        <ToolButton
          title={panMode ? '平移模式开启：点击切回框选（按住空格也可临时平移）' : '框选模式：点击切换为平移（或按住空格 / 中键拖拽）'}
          active={panMode}
          onClick={() => setPanMode((v) => !v)}
        >
          {panMode ? <Hand className="w-4 h-4" /> : <MousePointer2 className="w-4 h-4" />}
        </ToolButton>
        {sandbox && (
          <>
            <Sep />
            <ToolButton title="启动全部设备" onClick={startAll}><Play className="w-4 h-4 text-[#2e9e44]" /></ToolButton>
            <ToolButton title="停止全部设备" onClick={stopAll}><Square className="w-4 h-4 text-[#1e88e5]" /></ToolButton>
            <Sep />
            <ToolButton
              title="示例拓扑"
              onClick={() => {
                const el = containerRef.current?.getBoundingClientRect();
                setCtxMenu({
                  x: (el?.left ?? 0) + 260,
                  y: (el?.top ?? 0) - 4,
                  deviceId: undefined,
                  items: SANDBOX_PRESETS.map((p) => ({ key: `preset:${p.id}`, label: p.name })),
                });
              }}
            >
              <LayoutTemplate className="w-4 h-4" />
            </ToolButton>
          </>
        )}
        {sandbox && (
          <>
            <Sep />
            <ToolButton title="添加文本注释（HCL 图形绘制）" active={placingAnnotation === 'text'} onClick={() => { cancelInteraction(); setPlacingAnnotation((v) => (v === 'text' ? null : 'text')); }}>
              <Type className="w-4 h-4" />
            </ToolButton>
            <ToolButton title="画矩形（HCL 图形绘制）" active={placingAnnotation === 'rect'} onClick={() => { cancelInteraction(); setPlacingAnnotation((v) => (v === 'rect' ? null : 'rect')); }}>
              <Square className="w-4 h-4" />
            </ToolButton>
            <ToolButton title="画椭圆（HCL 图形绘制）" active={placingAnnotation === 'ellipse'} onClick={() => { cancelInteraction(); setPlacingAnnotation((v) => (v === 'ellipse' ? null : 'ellipse')); }}>
              <Circle className="w-4 h-4" />
            </ToolButton>
            <ToolButton title="工作区截图（导出 PNG）" onClick={exportPng}><Camera className="w-4 h-4" /></ToolButton>
          </>
        )}
        {!sandbox && (
          <>
            <Sep />
            <ToolButton title="重置本关" onClick={() => onResetLab?.()}><RotateCcw className="w-4 h-4" /></ToolButton>
          </>
        )}
        <div className="ml-auto text-[11px] text-[#8a9199] pr-1 whitespace-nowrap">
          {Math.round(viewport.scale * 100)}%
        </div>
      </div>

      {/* Lab pack & selector bar */}
      {!sandbox && labs && (
        <div className="shrink-0 flex flex-col bg-white border-b border-[#d3d7dc]">
          {labPacks && labPacks.length > 1 && (
            <div className="flex items-center gap-1.5 px-2 pt-1.5 pb-1 border-b border-[#edf0f2] bg-[#f8f9fa]">
              <span className="text-[11px] font-medium text-[#8a9199] mr-1">课程关卡包：</span>
              {labPacks.map((pack) => {
                const active = pack.id === activePackId;
                const passedCount = pack.labs.filter((l) => passedLabIds?.has(l.id)).length;
                return (
                  <button
                    key={pack.id}
                    onClick={() => onSelectPack?.(pack.id)}
                    title={pack.subtitle}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-medium transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[#1e88e5] text-white border-[#1e88e5]'
                        : 'bg-white text-[#5a6067] border-[#dfe3e7] hover:bg-[#f2f4f6]'
                    }`}
                  >
                    <span>{pack.title}</span>
                    <span
                      className={`text-[10.5px] px-1.5 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-[#edf0f2] text-[#8a9199]'
                      }`}
                    >
                      {passedCount}/{pack.labs.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1 px-2 py-1.5">
            {labs.map((lab) => {
              const active = lab.id === activeLab?.id;
              const passed = passedLabIds?.has(lab.id);
              return (
                <button
                  key={lab.id}
                  onClick={() => onSelectLab?.(lab.id)}
                  className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] cursor-pointer ${
                    active
                      ? 'border-[#1e88e5] bg-[#eaf3fd] text-[#1565c0]'
                      : 'border-[#dfe3e7] bg-white text-[#5a6067] hover:bg-[#f2f4f6]'
                  }`}
                >
                  <span className="text-[10.5px] text-[#8a9199]">#{lab.number}</span>
                  {lab.title}
                  {passed && <span className="text-[#2e7d32]">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-h-0 flex">
        {/* Left panel: device sidebar in sandbox, collapsible LabPanel in lab mode */}
        {sandbox ? (
          <DeviceSidebar
            collapsed={sidebarCollapsed}
            onToggle={toggleSidebar}
            connectMode={connectMode}
            placingType={placingType}
            placingModel={placingModel}
            flyoutKind={flyout?.kind ?? null}
            onPickModel={(type, model) => startPlacing(type, model)}
            onDragModel={(type, model, x, y) => setDragGhost({ type, model, x, y, sx: x, sy: y, moved: false })}
            onConnect={() => {
              if (connectMode) cancelInteraction();
              else enterConnect();
              setFlyout(null);
            }}
            onOpenFlyout={(kind, top) => {
              setPlacingType(null);
              setFlyout((prev) => (prev?.kind === kind ? null : { kind, top }));
            }}
          />
        ) : labPanelOpen && activeLab ? (
          <div className="w-[320px] shrink-0 min-h-0 flex flex-col bg-white border-r border-[#d3d7dc]">
            <div className="h-8 shrink-0 flex items-center justify-between px-2.5 bg-[#f0f2f4] border-b border-[#dfe3e7]">
              <span className="text-[12px] font-medium text-[#3c4043]">实验内容与任务</span>
              <TipWrap label="隐藏实验任务">
                <button
                  onClick={() => setLabPanelOpen(false)}
                  aria-label="隐藏实验任务"
                  className="w-6 h-6 flex items-center justify-center rounded text-[#5a6067] hover:bg-[#e1e4e8] cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </TipWrap>
            </div>
            <div className="flex-1 min-h-0">
              <LabPanel
                lab={activeLab}
                checks={labChecks}
                vendor={effectiveVendor}
                allPassed={allPassed}
                hasNext={Boolean(nextLab)}
                onNext={() => nextLab && onSelectLab?.(nextLab.id)}
                lastPing={lastPing}
              />
            </div>
          </div>
        ) : (
          <div className="w-8 shrink-0 flex flex-col items-center py-2 bg-[#f0f2f4] border-r border-[#d3d7dc]">
            <TipWrap label="显示实验任务">
              <button
                onClick={() => setLabPanelOpen(true)}
                aria-label="显示实验任务"
                className="w-6 h-6 flex items-center justify-center rounded text-[#5a6067] hover:bg-[#e1e4e8] cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </TipWrap>
            <button
              onClick={() => setLabPanelOpen(true)}
              className="mt-2 text-[11px] text-[#5a6067] hover:text-[#1565c0] [writing-mode:vertical-rl] tracking-wider cursor-pointer"
            >
              实验任务
            </button>
          </div>
        )}

        {/* Canvas */}
        <div className="flex-1 min-w-0 relative border-r border-[#d3d7dc]">
          <HclCanvas
            topology={topology}
            state={networkState}
            vendor={effectiveVendor}
            containerRef={containerRef}
            viewport={viewport}
            onViewportChange={setViewport}
            showGrid={showGrid}
            showIfLabels={showIfLabels}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectDevice}
            selectedIds={selectedIds}
            onSelectDevices={selectDevices}
            selectedLinkId={selectedLinkId}
            onSelectLink={selectLink}
            panMode={panMode}
            onDeviceDragStart={() => pushHistory(topology)}
            showDeviceNames={showDeviceNames}
            annotations={topology.annotations || []}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={selectAnnotation}
            onMoveAnnotation={moveAnnotation}
            onAnnotationDragStart={() => pushHistory(topology)}
            onAnnotationDoubleClick={editAnnotationText}
            placingAnnotation={placingAnnotation}
            onPlaceAnnotation={placeAnnotation}
            editingAnnotationId={editingAnnotationId}
            onCommitAnnotationText={commitAnnotationText}
            onCancelAnnotationEdit={cancelAnnotationEdit}
            onMoveDevice={moveDevice}
            onDeviceContextMenu={openDeviceMenu}
            onLinkContextMenu={(id, x, y) =>
              setCtxMenu({
                x, y, linkId: id,
                items: sandbox
                  ? [
                      { key: 'capture-link', label: captureLinks.has(id) ? '停止抓包' : '开始抓包', icon: <TerminalSquare className="w-3.5 h-3.5" /> },
                      { key: 'fault-link', label: topology.links.find((l) => l.id === id)?.down ? '恢复链路（解除故障）' : '故障注入：断开链路', icon: <TerminalSquare className="w-3.5 h-3.5" /> },
                      { key: 'delete-link', label: '删除连线', danger: true, icon: <Trash2 className="w-3.5 h-3.5" /> },
                    ]
                  : [{ key: 'noop', label: '实验拓扑不可修改连线', disabled: true }],
              })
            }
            onDeviceDoubleClick={openTerminal}
            connectMode={connectMode}
            pendingSource={pendingSource}
            onConnectClickDevice={handleConnectClickDevice}
            placingType={placingType}
            placingModel={placingModel}
            onPlaceDevice={(type, model, x, y) => addDevice(type, model, x, y)}
            onCancelInteraction={cancelInteraction}
            bootingIds={bootingIds}
            flashLinkIds={flashLinkIds}
          />
        </div>

        {/* Right dock: status/inspector + capture */}
        <div className="w-[320px] shrink-0 min-h-0 flex flex-col bg-white">
          <div className="h-8 shrink-0 flex items-stretch bg-[#f0f2f4] border-b border-[#dfe3e7]">
            {(sandbox
              ? ([
                  ['main', '状态'],
                  ['inspect', '设备透视'],
                  ['capture', '抓包'],
                ] as const)
              : ([
                  ['inspect', '设备透视'],
                  ['capture', '抓包'],
                ] as const)
            ).map(([key, label]) => (
              <button
                key={key}
                className={`px-3 text-[12px] border-b-2 ${
                  dockTab === key
                    ? 'border-[#1e88e5] bg-white text-[#1565c0] font-medium'
                    : 'border-transparent text-[#5a6067] hover:bg-[#e8ebee]'
                }`}
                onClick={() => setDockTab(key)}
              >
                {label}
              </button>
            ))}
            {dockTab === 'inspect' && selectedDeviceId && topology.devices[selectedDeviceId] && (
              <span className="ml-auto self-center pr-2 text-[11px] text-[#8a9199] truncate">
                {topology.devices[selectedDeviceId].name}
              </span>
            )}
          </div>
          <div className="flex-1 min-h-0">
            {dockTab === 'main' && sandbox && (
                <SandboxPanels
                  topology={topology}
                  state={networkState}
                  vendor={effectiveVendor}
                  bootingIds={bootingIds}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={selectDevice}
                  onDeviceContextMenu={openDeviceMenu}
                  onLinkContextMenu={(id, x, y) =>
                    setCtxMenu({
                      x, y, linkId: id,
                      items: [
                        { key: 'capture-link', label: captureLinks.has(id) ? '停止抓包' : '开始抓包', icon: <TerminalSquare className="w-3.5 h-3.5" /> },
                        { key: 'fault-link', label: topology.links.find((l) => l.id === id)?.down ? '恢复链路（解除故障）' : '故障注入：断开链路', icon: <TerminalSquare className="w-3.5 h-3.5" /> },
                      { key: 'delete-link', label: '删除连线', danger: true, icon: <Trash2 className="w-3.5 h-3.5" /> },
                      ],
                    })
                  }
                />
            )}
            {dockTab === 'capture' && (
              <CapturePanel
                packets={packets}
                captureEntries={Array.from(captureLinks).map((id) => ({ id, label: linkLabelOf(id) }))}
                selectedId={selectedPacketId}
                onSelect={setSelectedPacketId}
                onStop={toggleCapture}
                onExport={exportPcap}
                onClear={clearPackets}
              />
            )}
            {dockTab === 'inspect' && (
              <DeviceInspector
                device={selectedDeviceId ? topology.devices[selectedDeviceId] ?? null : null}
                topology={topology}
                state={networkState}
                vendor={effectiveVendor}
                bootingIds={bootingIds}
                onStart={startDevice}
                onStop={stopDevice}
                onSetIfIp={setInterfaceIp}
                onToggleIfAdmin={toggleInterfaceAdmin}
                onSetPcConfig={setPcConfig}
              />
            )}
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div className="h-7 shrink-0 flex items-center gap-2 px-3 bg-[#f5f6f8] border-t border-[#d3d7dc] text-[11px] text-[#7a828a]">
        <span>
          设备 {devices.length} · 连线 {topology.links.length}
          {sandbox && ` · 运行 ${runningCount}`}
        </span>
        {dirty && <span className="text-[#b26a00]">· 有未导出改动</span>}
        {selectedIds.size > 1 && <span className="text-[#1565c0]">· 选中 {selectedIds.size} 台</span>}
        {minimizedWins.length > 0 && (
          <div className="flex items-center gap-1 ml-2">
            {minimizedWins.map((w) => {
              const d = topology.devices[w.deviceId];
              if (!d) return null;
              return (
                <button
                  key={w.deviceId}
                  className="flex items-center gap-1 px-2 py-[2px] rounded border border-[#d3d7dc] bg-white text-[#3c4043] hover:bg-[#eaf3fd]"
                  onClick={() => {
                    focusWindow(w.deviceId);
                    setWindows((prev) => prev.map((win) => (win.deviceId === w.deviceId ? { ...win, minimized: false } : win)));
                  }}
                >
                  <TerminalSquare className="w-3 h-3 text-[#8a9199]" />
                  {d.name}
                </button>
              );
            })}
          </div>
        )}
        <span className="ml-auto">NetLab 数通实验室 · 非官方模拟环境</span>
      </div>

      {/* Floating terminal windows (positioned over the whole workbench) */}
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 500 }}>
        {windows.map((win) => {
          const dev = topology.devices[win.deviceId];
          if (!dev) return null;
          return (
            <TerminalWindow
              key={win.deviceId}
              win={win}
              device={dev}
              session={getSession(win.deviceId)}
              logs={logs[win.deviceId] || []}
              vendor={effectiveVendor}
              fontSize={settings.termFontSize}
              theme={settings.termTheme}
              onExecute={handleExecute}
              onClose={requestCloseWindow}
              onMinimize={minimizeWindow}
              onFocus={focusWindow}
              onMove={moveWindow}
              onResize={resizeWindow}
            />
          );
        })}
      </div>

      {/* Overlays */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={ctxMenu.items}
          onClose={() => setCtxMenu(null)}
          onPick={(key) => {
            if (key.startsWith('preset:')) loadPreset(key.slice(7));
            else handleMenuPick(key);
          }}
        />
      )}
      {flyout && (
        <DeviceFlyout
          models={FLYOUTS[flyout.kind] || []}
          anchorTop={flyout.top}
          onPick={(m) => startPlacing(m.type, m.model)}
          onDragStart={(m, x, y) => {
            setDragGhost({ type: m.type, model: m.model, x, y, sx: x, sy: y, moved: false });
          }}
          onClose={() => setFlyout(null)}
        />
      )}
      {dragGhost && dragGhost.moved && (
        <div
          className="fixed pointer-events-none z-[999] opacity-80"
          style={{ left: dragGhost.x, top: dragGhost.y, transform: 'translate(-50%, -50%)' }}
        >
          <HclDeviceTile type={dragGhost.type} model={dragGhost.model ?? undefined} running={false} />
        </div>
      )}
      {portPicker && pickerDevice && (
        <PortPicker
          device={pickerDevice}
          vendor={effectiveVendor}
          usedPorts={usedPortsOf(pickerDevice.id)}
          x={portPicker.x}
          y={portPicker.y}
          title={portPicker.stage === 'source' ? '选择源接口' : '选择目的接口'}
          onPick={handlePickPort}
          onClose={() => setPortPicker(null)}
        />
      )}
      {configDevice && (
        <ConfigDialog
          device={configDevice}
          state={networkState}
          vendor={effectiveVendor}
          onUpdatePcConfig={(ip, mask, gateway) =>
            commit((prev) => {
              const d = prev.devices[configDevice.id];
              if (!d) return prev;
              return { ...prev, devices: { ...prev.devices, [d.id]: { ...d, pcConfig: { ip, mask, gateway } } } };
            })
          }
          onUpdateSta={(ssid, dhcpClient) =>
            commit((prev) => {
              const d = prev.devices[configDevice.id];
              if (!d) return prev;
              return {
                ...prev,
                devices: {
                  ...prev.devices,
                  [d.id]: {
                    ...d,
                    staSsid: ssid || undefined,
                    dhcpClient,
                    pcConfig: dhcpClient ? { ip: '', mask: '255.255.255.0', gateway: '' } : d.pcConfig,
                  },
                },
              };
            })
          }
          onToggleInterfaceAdmin={(ifName) =>
            commit((prev) => {
              const d = prev.devices[configDevice.id];
              const iface = d?.interfaces[ifName];
              if (!d || !iface) return prev;
              return {
                ...prev,
                devices: {
                  ...prev.devices,
                  [d.id]: { ...d, interfaces: { ...d.interfaces, [ifName]: { ...iface, adminUp: !iface.adminUp } } },
                },
              };
            })
          }
          onClose={() => setConfigDeviceId(null)}
        />
      )}
      {renameDevice && (
        <RenameDialog
          device={renameDevice}
          onApply={(name) =>
            commit((prev) => {
              const d = prev.devices[renameDevice.id];
              if (!d) return prev;
              return { ...prev, devices: { ...prev.devices, [d.id]: { ...d, name } } };
            })
          }
          onClose={() => setRenameDeviceId(null)}
        />
      )}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {settingsOpen && (
        <SettingsDialog settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />
      )}
      {closePrompt && (
        <SaveReminderDialog
          reason={closePrompt.kind === 'exit' ? '退出软件前：' : '关闭终端前：'}
          onExportAndContinue={() => {
            exportProject();
            proceedClose();
          }}
          onContinue={proceedClose}
          onCancel={() => setClosePrompt(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[990] px-3.5 py-2 rounded bg-[#2b3138] text-white text-[12px] shadow-lg">
          {toast}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importProject(f);
          e.target.value = '';
        }}
      />
    </div>
  );
};