import React, { useEffect, useRef, useState } from 'react';
import { Annotation, ComputedNetworkState, DeviceType, Topology, VendorMode } from '../../engine/types';
import { formatHclIfLabel, formatIfShort } from '../../engine/vendor';
import { HclDeviceTile } from './icons';

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

interface Props {
  topology: Topology;
  state: ComputedNetworkState;
  vendor: VendorMode;
  containerRef: React.RefObject<HTMLDivElement | null>;
  viewport: Viewport;
  onViewportChange: (v: Viewport) => void;
  showGrid: boolean;
  showIfLabels: boolean;
  selectedDeviceId: string | null;
  onSelectDevice: (id: string | null, additive?: boolean) => void;
  selectedIds: Set<string>;
  onSelectDevices: (ids: string[], additive: boolean) => void;
  selectedLinkId: string | null;
  onSelectLink: (id: string | null) => void;
  panMode: boolean;
  onDeviceDragStart: (id: string) => void;
  showDeviceNames: boolean;
  annotations: Annotation[];
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onMoveAnnotation: (id: string, x: number, y: number) => void;
  onAnnotationDragStart: (id: string) => void;
  onAnnotationDoubleClick: (id: string) => void;
  placingAnnotation: 'text' | 'rect' | 'ellipse' | null;
  onPlaceAnnotation: (kind: 'text' | 'rect' | 'ellipse', x: number, y: number) => void;
  editingAnnotationId: string | null;
  onCommitAnnotationText: (id: string, text: string) => void;
  onCancelAnnotationEdit: () => void;
  onMoveDevice: (id: string, x: number, y: number) => void;
  onDeviceContextMenu: (id: string, clientX: number, clientY: number) => void;
  onLinkContextMenu: (id: string, clientX: number, clientY: number) => void;
  onDeviceDoubleClick: (id: string) => void;
  connectMode: boolean;
  pendingSource: { deviceId: string; ifName: string } | null;
  onConnectClickDevice: (id: string, clientX: number, clientY: number) => void;
  placingType: DeviceType | null;
  placingModel?: string | null;
  onPlaceDevice: (type: DeviceType, model: string | null, x: number, y: number) => void;
  onCancelInteraction: () => void;
  bootingIds: Set<string>;
  flashLinkIds: Set<string>;
}

const WORLD_W = 4000;
const WORLD_H = 3000;

export const HclCanvas: React.FC<Props> = ({
  topology,
  state,
  vendor,
  containerRef,
  viewport,
  onViewportChange,
  showGrid,
  showIfLabels,
  selectedDeviceId,
  onSelectDevice,
  selectedIds,
  onSelectDevices,
  selectedLinkId,
  onSelectLink,
  panMode,
  onDeviceDragStart,
  showDeviceNames,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  onMoveAnnotation,
  onAnnotationDragStart,
  onAnnotationDoubleClick,
  placingAnnotation,
  onPlaceAnnotation,
  editingAnnotationId,
  onCommitAnnotationText,
  onCancelAnnotationEdit,
  onMoveDevice,
  onDeviceContextMenu,
  onLinkContextMenu,
  onDeviceDoubleClick,
  connectMode,
  pendingSource,
  onConnectClickDevice,
  placingType,
  placingModel,
  onPlaceDevice,
  onCancelInteraction,
  bootingIds,
  flashLinkIds,
}) => {
  const panRef = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);
  const dragRef = useRef<{ id: string; ox: number; oy: number; moved: boolean; keptGroup?: boolean } | null>(null);
  const marqueeRef = useRef<{ sx: number; sy: number; additive: boolean } | null>(null);
  const annDragRef = useRef<{ id: string; ox: number; oy: number; moved: boolean } | null>(null);
  const spaceRef = useRef(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  // Space = temporary hand tool (HCL / eNSP habit), ignored while typing.
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping(e.target)) {
        spaceRef.current = true;
        setSpaceHeld(true);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceRef.current = false;
        setSpaceHeld(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const devices = Object.values(topology.devices);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.x) / viewport.scale,
      y: (clientY - rect.top - viewport.y) / viewport.scale,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const next = Math.min(2.5, Math.max(0.35, viewport.scale * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    onViewportChange({
      scale: next,
      x: mx - ((mx - viewport.x) / viewport.scale) * next,
      y: my - ((my - viewport.y) / viewport.scale) * next,
    });
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    if (placingType) {
      const w = toWorld(e.clientX, e.clientY);
      onPlaceDevice(placingType, placingModel ?? null, w.x, w.y);
      return;
    }
    if (placingAnnotation) {
      // preventDefault: stop the mousedown default focus steal, which would blur
      // (and instantly commit) the inline input that mounts right after placement
      e.preventDefault();
      const w = toWorld(e.clientX, e.clientY);
      onPlaceAnnotation(placingAnnotation, w.x, w.y);
      return;
    }
    // preventDefault stops native text selection while panning / marqueeing
    e.preventDefault();
    if (e.button === 1 || spaceRef.current || panMode) {
      panRef.current = { sx: e.clientX, sy: e.clientY, vx: viewport.x, vy: viewport.y, moved: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button === 0 && !connectMode) {
      const w = toWorld(e.clientX, e.clientY);
      marqueeRef.current = { sx: w.x, sy: w.y, additive: e.ctrlKey || e.metaKey || e.shiftKey };
      setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (connectMode || placingType) {
      setCursorWorld(toWorld(e.clientX, e.clientY));
    }
    if (marqueeRef.current) {
      const w = toWorld(e.clientX, e.clientY);
      setMarquee({ x1: marqueeRef.current.sx, y1: marqueeRef.current.sy, x2: w.x, y2: w.y });
      return;
    }
    if (annDragRef.current) {
      const w = toWorld(e.clientX, e.clientY);
      if (!annDragRef.current.moved) onAnnotationDragStart(annDragRef.current.id);
      annDragRef.current.moved = true;
      onMoveAnnotation(annDragRef.current.id, w.x - annDragRef.current.ox, w.y - annDragRef.current.oy);
      return;
    }
    if (dragRef.current) {
      const w = toWorld(e.clientX, e.clientY);
      if (!dragRef.current.moved) onDeviceDragStart(dragRef.current.id);
      dragRef.current.moved = true;
      onMoveDevice(dragRef.current.id, w.x - dragRef.current.ox, w.y - dragRef.current.oy);
      return;
    }
    if (panRef.current) {
      const dx = e.clientX - panRef.current.sx;
      const dy = e.clientY - panRef.current.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        panRef.current.moved = true;
        setPanning(true);
      }
      if (panRef.current.moved) {
        onViewportChange({ ...viewport, x: panRef.current.vx + dx, y: panRef.current.vy + dy });
      }
    }
  };

  const handlePointerUp = () => {
    if (marqueeRef.current) {
      const m = marqueeRef.current;
      marqueeRef.current = null;
      setMarquee(null);
      const cur = marquee;
      if (cur) {
        const x1 = Math.min(cur.x1, cur.x2);
        const x2 = Math.max(cur.x1, cur.x2);
        const y1 = Math.min(cur.y1, cur.y2);
        const y2 = Math.max(cur.y1, cur.y2);
        if (x2 - x1 < 4 && y2 - y1 < 4) {
          if (!m.additive) onSelectDevices([], false);
        } else {
          const ids = devices.filter((d) => d.x >= x1 && d.x <= x2 && d.y >= y1 && d.y <= y2).map((d) => d.id);
          onSelectDevices(ids, m.additive);
        }
      }
    }
    if (panRef.current && !panRef.current.moved && !connectMode && !placingType) {
      onSelectDevice(null);
      onSelectLink(null);
    }
    panRef.current = null;
    dragRef.current = null;
    annDragRef.current = null;
    setPanning(false);
  };

  const ifLabel = (canonical: string) =>
    vendor === 'h3c' ? formatHclIfLabel(canonical) : formatIfShort(canonical, vendor);

  const cursor = connectMode || placingType ? 'crosshair' : panning ? 'grabbing' : spaceHeld || panMode ? 'grab' : 'default';

  const sourceDev = pendingSource ? topology.devices[pendingSource.deviceId] : null;

  // parallel links between the same device pair get a perpendicular spread so
  // their lines and interface labels do not stack on top of each other
  const pairSeq = new Map<string, { idx: number; count: number }>();
  {
    const counts = new Map<string, number>();
    const seen = new Map<string, number>();
    topology.links.forEach((l) => {
      const k = [l.fromDeviceId, l.toDeviceId].sort().join('|');
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    topology.links.forEach((l) => {
      const k = [l.fromDeviceId, l.toDeviceId].sort().join('|');
      const idx = seen.get(k) || 0;
      seen.set(k, idx + 1);
      pairSeq.set(l.id, { idx, count: counts.get(k) || 1 });
    });
  }

  const gridSize = 24 * viewport.scale;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden bg-[#f7f8f9] touch-none"
      style={{
        cursor,
        ...(showGrid
          ? {
              backgroundImage:
                'linear-gradient(to right, #e4e7ea 1px, transparent 1px), linear-gradient(to bottom, #e4e7ea 1px, transparent 1px)',
              backgroundSize: `${gridSize}px ${gridSize}px`,
              backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            }
          : {}),
      }}
      onWheel={handleWheel}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        onCancelInteraction();
      }}
    >
      <div
        className="absolute origin-top-left"
        style={{
          width: WORLD_W,
          height: WORLD_H,
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
        }}
      >
        {/* Links layer (covers negative world coords too) */}
        <svg
          className="absolute"
          style={{ left: -WORLD_W, top: -WORLD_H }}
          width={WORLD_W * 3}
          height={WORLD_H * 3}
          viewBox={`${-WORLD_W} ${-WORLD_H} ${WORLD_W * 3} ${WORLD_H * 3}`}
        >
          {topology.links.map((link) => {
            const a = topology.devices[link.fromDeviceId];
            const b = topology.devices[link.toDeviceId];
            if (!a || !b) return null;
            const up = Boolean(state.interfaceUp[a.id]?.[link.fromIf] && state.interfaceUp[b.id]?.[link.toIf]);
            const color = link.down ? '#e53935' : up ? '#58b947' : '#b9bfc6';
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const seq = pairSeq.get(link.id) || { idx: 0, count: 1 };
            const spread = (seq.idx - (seq.count - 1) / 2) * 18;
            const cx = (a.x + b.x) / 2 + nx * spread * 2;
            const cy = (a.y + b.y) / 2 + ny * spread * 2;
            const pathD = spread === 0 ? `M ${a.x} ${a.y} L ${b.x} ${b.y}` : `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
            const qPoint = (t: number) => ({
              x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x,
              y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y,
            });
            const pa = qPoint(0.24);
            const pb = qPoint(0.76);
            const labelA = { x: pa.x + nx * 10, y: pa.y + ny * 10 };
            const labelB = { x: pb.x + nx * 10, y: pb.y + ny * 10 };
            const flashing = flashLinkIds.has(link.id);
            const selected = link.id === selectedLinkId;
            return (
              <g key={link.id}>
                {selected && (
                  <path d={pathD} fill="none" stroke="#1e88e5" strokeWidth={6} strokeOpacity={0.35} />
                )}
                <path
                  d={pathD}
                  fill="none"
                  stroke={selected ? '#1e88e5' : color}
                  strokeWidth={2.2}
                  strokeDasharray={link.down ? '7 5' : undefined}
                  className={flashing ? 'hcl-link-flash' : undefined}
                />
                {/* fat invisible hit area for click-select / right-click, screen-width aware */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(14, 12 / viewport.scale)}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    onSelectLink(link.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onLinkContextMenu(link.id, e.clientX, e.clientY);
                  }}
                />
                {showIfLabels && (
                  <>
                    <text x={labelA.x} y={labelA.y} fontSize="10.5" fill="#5a6067" textAnchor="middle" stroke="#f7f8f9" strokeWidth="3" paintOrder="stroke" style={{ pointerEvents: 'none' }}>
                      {ifLabel(link.fromIf)}
                    </text>
                    <text x={labelB.x} y={labelB.y} fontSize="10.5" fill="#5a6067" textAnchor="middle" stroke="#f7f8f9" strokeWidth="3" paintOrder="stroke" style={{ pointerEvents: 'none' }}>
                      {ifLabel(link.toIf)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          {/* wireless associations (STA <-> AP), dashed, not clickable */}
          {Object.entries(state.wireless).map(([staId, assoc]) => {
            const sta = topology.devices[staId];
            const ap = topology.devices[assoc.apId];
            if (!sta || !ap) return null;
            const mx = (sta.x + ap.x) / 2;
            const my = (sta.y + ap.y) / 2;
            return (
              <g key={`wlan-${staId}`} style={{ pointerEvents: 'none' }}>
                <line x1={sta.x} y1={sta.y} x2={ap.x} y2={ap.y} stroke="#00acc1" strokeWidth={1.8} strokeDasharray="5 4" />
                <text x={mx} y={my - 6} fontSize="10" fill="#00838f" textAnchor="middle" stroke="#f7f8f9" strokeWidth="3" paintOrder="stroke">
                  {assoc.ssid}
                </text>
              </g>
            );
          })}
          {/* in-progress connection line */}
          {connectMode && sourceDev && cursorWorld && (
            <line
              x1={sourceDev.x} y1={sourceDev.y} x2={cursorWorld.x} y2={cursorWorld.y}
              stroke="#1e88e5" strokeWidth={1.6} strokeDasharray="6 4"
            />
          )}
        </svg>

        {/* Annotations (HCL habit: text / rectangle / ellipse on the workbench) */}
        {annotations.map((a) => {
          const sel = a.id === selectedAnnotationId;
          return (
            <div
              key={a.id}
              className={`absolute select-none ${sel ? 'ring-2 ring-[#1e88e5] ring-offset-1 ring-offset-[#f7f8f9]' : ''}`}
              style={{
                left: a.x,
                top: a.y,
                width: a.w,
                height: a.h,
                transform: 'translate(-50%, -50%)',
                cursor: 'move',
                borderRadius: a.kind === 'ellipse' ? '50%' : a.kind === 'text' ? 3 : 2,
                border: a.kind === 'text' ? 'none' : '2px solid #8a9199',
                background: a.kind === 'text' ? 'rgba(255,248,196,0.85)' : 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPointerDown={(e) => {
                if (e.button === 2) return;
                e.stopPropagation();
                e.preventDefault();
                onSelectAnnotation(a.id);
                const w = toWorld(e.clientX, e.clientY);
                annDragRef.current = { id: a.id, ox: w.x - a.x, oy: w.y - a.y, moved: false };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (annDragRef.current?.id === a.id) {
                  const w = toWorld(e.clientX, e.clientY);
                  if (!annDragRef.current.moved) onAnnotationDragStart(a.id);
                  annDragRef.current.moved = true;
                  onMoveAnnotation(a.id, w.x - annDragRef.current.ox, w.y - annDragRef.current.oy);
                }
              }}
              onPointerUp={() => (annDragRef.current = null)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (a.kind === 'text') onAnnotationDoubleClick(a.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onSelectAnnotation(a.id);
              }}
            >
              {a.kind === 'text' && a.id === editingAnnotationId ? (
                <input
                  autoFocus
                  defaultValue={a.text || ''}
                  placeholder="输入注释文字"
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full bg-transparent outline-none border-none text-center text-[13px] leading-tight text-[#3c4043] px-1 select-text"
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') onCommitAnnotationText(a.id, e.currentTarget.value);
                    else if (e.key === 'Escape') onCancelAnnotationEdit();
                  }}
                  onBlur={(e) => onCommitAnnotationText(a.id, e.currentTarget.value)}
                />
              ) : a.kind === 'text' ? (
                <span className="text-[13px] leading-tight text-[#3c4043] px-1 text-center whitespace-pre-wrap">{a.text || '双击编辑文本'}</span>
              ) : null}
            </div>
          );
        })}

        {/* Device nodes */}
        {devices.map((dev) => {
          const running = dev.running !== false;
          const booting = bootingIds.has(dev.id);
          const selected = selectedIds.has(dev.id) || dev.id === selectedDeviceId;
          const isSource = pendingSource?.deviceId === dev.id;
          return (
            <div
              key={dev.id}
              className="absolute flex flex-col items-center select-none"
              style={{ left: dev.x, top: dev.y, transform: 'translate(-50%, -50%)' }}
              onPointerDown={(e) => {
                if (e.button === 2) return;
                e.stopPropagation();
                if (placingType) {
                  const w = toWorld(e.clientX, e.clientY);
                  onPlaceDevice(placingType, placingModel ?? null, w.x, w.y);
                  return;
                }
                if (connectMode) {
                  onConnectClickDevice(dev.id, e.clientX, e.clientY);
                  return;
                }
                const additive = e.ctrlKey || e.metaKey || e.shiftKey;
                // dragging a member of a multi-selection keeps the whole group;
                // a plain click without drag collapses to single selection on pointerup
                const keptGroup = !additive && selectedIds.has(dev.id) && selectedIds.size > 1;
                if (!keptGroup) onSelectDevice(dev.id, additive);
                const w = toWorld(e.clientX, e.clientY);
                dragRef.current = { id: dev.id, ox: w.x - dev.x, oy: w.y - dev.y, moved: false, keptGroup };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (dragRef.current?.id === dev.id) {
                  const w = toWorld(e.clientX, e.clientY);
                  if (!dragRef.current.moved) onDeviceDragStart(dev.id);
                  dragRef.current.moved = true;
                  onMoveDevice(dev.id, w.x - dragRef.current.ox, w.y - dragRef.current.oy);
                }
              }}
              onPointerUp={() => {
                const d = dragRef.current;
                if (d && !d.moved && d.keptGroup) onSelectDevice(d.id, false);
                dragRef.current = null;
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (!connectMode && !placingType) onDeviceDoubleClick(dev.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDeviceContextMenu(dev.id, e.clientX, e.clientY);
              }}
            >
              <div
                className={`rounded-[10px] ${selected || isSource ? 'ring-2 ring-[#1e88e5] ring-offset-1 ring-offset-[#f7f8f9]' : ''}`}
                style={{ cursor: connectMode ? 'crosshair' : 'move' }}
              >
                <HclDeviceTile type={dev.type} model={dev.model} running={running} booting={booting} />
              </div>
              {showDeviceNames && (
                <div className="mt-1 text-[11.5px] leading-none text-[#33383d] whitespace-nowrap px-1 py-0.5 rounded bg-[#f7f8f9]/85">
                  {dev.name}
                </div>
              )}
            </div>
          );
        })}

        {/* Marquee selection rectangle */}
        {marquee && (
          <div
            className="absolute pointer-events-none border border-dashed border-[#1e88e5] bg-[#1e88e5]/10"
            style={{
              left: Math.min(marquee.x1, marquee.x2),
              top: Math.min(marquee.y1, marquee.y2),
              width: Math.abs(marquee.x2 - marquee.x1),
              height: Math.abs(marquee.y2 - marquee.y1),
            }}
          />
        )}

        {/* Placement ghost */}
        {placingType && cursorWorld && (
          <div
            className="absolute pointer-events-none opacity-60"
            style={{ left: cursorWorld.x, top: cursorWorld.y, transform: 'translate(-50%, -50%)' }}
          >
            <HclDeviceTile type={placingType} model={placingModel ?? undefined} running={false} />
          </div>
        )}
      </div>

      {/* Interaction hint */}
      {placingAnnotation && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[#2b3138]/90 text-white text-xs pointer-events-none">
          点击画布放置{placingAnnotation === 'text' ? '文本（双击可编辑）' : placingAnnotation === 'rect' ? '矩形' : '椭圆'}，右键 / ESC 退出
        </div>
      )}
      {(panMode || spaceHeld) && !connectMode && !placingType && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[#2b3138]/90 text-white text-xs pointer-events-none">
          平移模式：拖动画布移动视图（松开空格 / 工具栏切回框选）
        </div>
      )}
      {(connectMode || placingType) && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[#2b3138]/90 text-white text-xs pointer-events-none">
          {placingType
            ? '连续添加模式：左键单击放置设备，右键或 ESC 退出'
            : pendingSource
              ? '点击目标设备并选择目的接口，右键或 ESC 退出连线'
              : '连线模式：点击源设备并选择源接口，右键或 ESC 退出'}
        </div>
      )}
    </div>
  );
};