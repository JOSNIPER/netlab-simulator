import React from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { DeviceType } from '../../engine/types';
import { DEVICE_MODELS } from '../../engine/vendor';
import { HclDeviceTile, HclCableTile } from './icons';
import { FlyoutModel } from './menus';

export interface SidebarGroup {
  kind: 'router' | 'switch' | 'firewall' | 'wireless' | 'pc';
  label: string;
  models: FlyoutModel[];
}

const GROUP_LABEL: Record<SidebarGroup['kind'], string> = {
  router: '路由器',
  switch: '交换机',
  firewall: '防火墙',
  wireless: '无线',
  pc: '终端',
};

const groupOf = (kind: SidebarGroup['kind']): SidebarGroup => ({
  kind,
  label: GROUP_LABEL[kind],
  models: DEVICE_MODELS.filter((m) =>
    kind === 'router'
      ? m.type === 'router'
      : kind === 'switch'
        ? m.type === 'l2-switch' || m.type === 'l3-switch'
        : kind === 'firewall'
          ? m.type === 'firewall'
          : kind === 'wireless'
            ? m.type === 'ac' || m.type === 'ap' || m.type === 'sta'
            : m.type === 'pc',
  ).map((m) => ({ type: m.type, model: m.model, desc: m.desc })),
});

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  groupOf('router'),
  groupOf('switch'),
  groupOf('firewall'),
  groupOf('wireless'),
  groupOf('pc'),
];

interface Props {
  collapsed: boolean;
  onToggle: () => void;
  connectMode: boolean;
  placingType: DeviceType | null;
  placingModel: string | null;
  flyoutKind: string | null;
  onPickModel: (type: DeviceType, model: string) => void;
  onDragModel: (type: DeviceType, model: string, x: number, y: number) => void;
  onConnect: () => void;
  onOpenFlyout: (kind: string, top: number) => void;
}

/**
 * Light device sidebar. Expanded = eNSP-style full model list; collapsed =
 * category rail. Both states share the same row geometry (30px tile left,
 * 12px label right) so icons and text keep their size/position across toggle.
 */
export const DeviceSidebar: React.FC<Props> = ({
  collapsed,
  onToggle,
  connectMode,
  placingType,
  placingModel,
  flyoutKind,
  onPickModel,
  onDragModel,
  onConnect,
  onOpenFlyout,
}) => {
  const rowBase = 'w-full flex items-center gap-2 px-2 py-1.5 text-left';
  const rowIdle = 'hover:bg-[#f2f4f6]';
  const rowActive = 'bg-[#eaf3fd]';

  if (collapsed) {
    const cats: { kind: 'router' | 'switch' | 'firewall' | 'wireless' | 'pc' | 'cable'; label: string }[] = [
      { kind: 'router', label: '路由器' },
      { kind: 'switch', label: '交换机' },
      { kind: 'firewall', label: '防火墙' },
      { kind: 'wireless', label: '无线' },
      { kind: 'pc', label: '终端' },
      { kind: 'cable', label: '连线' },
    ];
    return (
      <div className="w-[96px] shrink-0 bg-white border-r border-[#d3d7dc] flex flex-col py-1.5">
        {cats.map((cat) => {
          const active =
            (cat.kind === 'cable' && connectMode) ||
            flyoutKind === cat.kind ||
            (placingType &&
              ((cat.kind === 'router' && placingType === 'router') ||
                (cat.kind === 'switch' && (placingType === 'l2-switch' || placingType === 'l3-switch')) ||
                (cat.kind === 'firewall' && placingType === 'firewall') ||
                (cat.kind === 'wireless' && (placingType === 'ac' || placingType === 'ap' || placingType === 'sta')) ||
                (cat.kind === 'pc' && placingType === 'pc')));
          return (
            <button
              key={cat.kind}
              className={`${rowBase} ${active ? rowActive : rowIdle}`}
              onClick={(e) => {
                if (cat.kind === 'cable') {
                  onConnect();
                } else {
                  const top = (e.currentTarget as HTMLElement).getBoundingClientRect().top;
                  onOpenFlyout(cat.kind, top);
                }
              }}
              title={cat.label}
            >
              {cat.kind === 'cable' ? (
                <HclCableTile size={30} active={Boolean(active)} />
              ) : (
                <HclDeviceTile
                  type={
                    cat.kind === 'router'
                      ? 'router'
                      : cat.kind === 'switch'
                        ? 'l2-switch'
                        : cat.kind === 'firewall'
                          ? 'firewall'
                          : cat.kind === 'wireless'
                            ? 'ac'
                            : 'pc'
                  }
                  running={false}
                  size={30}
                />
              )}
              <span className={`text-[12px] leading-none ${active ? 'text-[#1565c0] font-medium' : 'text-[#3c4043]'}`}>
                {cat.label}
              </span>
            </button>
          );
        })}
        <button
          className={`${rowBase} mt-auto text-[#5a6067] hover:bg-[#f2f4f6]`}
          onClick={onToggle}
          title="展开设备列表"
        >
          <PanelLeftOpen className="w-[30px] h-[30px] p-1.5" />
          <span className="text-[12px] leading-none">展开</span>
        </button>
      </div>
    );
  }

  return (
    <div className="w-[176px] shrink-0 bg-white border-r border-[#d3d7dc] flex flex-col min-h-0">
      <div className="flex-1 min-h-0 overflow-y-auto py-1.5">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.kind}>
            <div className="px-2.5 pt-2 pb-1 text-[10.5px] text-[#8a9199]">{group.label}</div>
            {group.models.map((m) => {
              const active = placingType === m.type && placingModel === m.model;
              return (
                <button
                  key={m.model}
                  className={`${rowBase} ${active ? rowActive : rowIdle}`}
                  title="拖拽到画布添加一台；单击进入连续添加"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    onDragModel(m.type, m.model, e.clientX, e.clientY);
                  }}
                  onClick={() => onPickModel(m.type, m.model)}
                >
                  <HclDeviceTile type={m.type} model={m.model} running={false} size={30} />
                  <span className="min-w-0">
                    <span className={`block text-[12px] leading-tight font-mono ${active ? 'text-[#1565c0] font-medium' : 'text-[#2f3437]'}`}>
                      {m.model}
                    </span>
                    <span className="block text-[10px] leading-tight text-[#8a9199]">{m.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        <div className="px-2.5 pt-2 pb-1 text-[10.5px] text-[#8a9199]">工具</div>
        <button
          className={`${rowBase} ${connectMode ? rowActive : rowIdle}`}
          onClick={onConnect}
          title="连线模式：点源设备选接口，再点目的设备选接口"
        >
          <HclCableTile size={30} active={connectMode} />
          <span className={`text-[12px] leading-none ${connectMode ? 'text-[#1565c0] font-medium' : 'text-[#3c4043]'}`}>连线</span>
        </button>
        <div className="px-2.5 pt-2 pb-1 text-[10px] leading-relaxed text-[#9aa2ab]">
          拖拽型号到画布添加单台；单击型号连续添加（右键 / ESC 退出）。
        </div>
      </div>
      <button
        className="shrink-0 flex items-center gap-2 px-2 py-2 border-t border-[#dfe3e7] text-[11px] text-[#5a6067] hover:bg-[#f2f4f6]"
        onClick={onToggle}
        title="收缩为类别栏"
      >
        <PanelLeftClose className="w-[30px] h-[30px] p-1.5" /> 收缩侧栏
      </button>
    </div>
  );
};