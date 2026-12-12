import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ComputedNetworkState, Device, VendorMode } from '../../engine/types';
import { formatIfShort, getDeviceModelLabel } from '../../engine/vendor';
import { HclDeviceTile } from './icons';
import { NetlabSettings } from './settings';

/* ---------- Generic context menu ---------- */

export interface MenuItem {
  key: string;
  label?: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
}

export const ContextMenu: React.FC<{
  x: number;
  y: number;
  items: MenuItem[];
  onPick: (key: string) => void;
  onClose: () => void;
}> = ({ x, y, items, onPick, onClose }) => {
  const left = Math.max(8, Math.min(x, window.innerWidth - 190));
  const top = Math.max(8, Math.min(y, window.innerHeight - items.length * 30 - 16));
  return (
    <div className="fixed inset-0 z-[900]" onPointerDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        className="absolute min-w-[168px] py-1 bg-white border border-[#cfd4d9] rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.18)] text-[12.5px] text-[#2f3437]"
        style={{ left, top }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {items.map((item, i) =>
          item.separator ? (
            <div key={i} className="my-1 border-t border-[#e4e7ea]" />
          ) : (
            <button
              key={item.key}
              disabled={item.disabled}
              className={`w-full flex items-center gap-2.5 px-3 py-[5px] text-left ${
                item.disabled
                  ? 'text-[#b3b9bf] cursor-default'
                  : item.danger
                    ? 'hover:bg-[#fdecec] text-[#c0392b]'
                    : 'hover:bg-[#eaf3fd]'
              }`}
              onClick={() => {
                if (!item.disabled) {
                  onPick(item.key);
                  onClose();
                }
              }}
            >
              <span className="w-4 h-4 flex items-center justify-center text-[#7a828a]">{item.icon}</span>
              {item.label}
            </button>
          )
        )}
      </div>
    </div>
  );
};

/* ---------- Port picker (connection workflow) ---------- */

export const PortPicker: React.FC<{
  device: Device;
  vendor: VendorMode;
  usedPorts: Set<string>;
  x: number;
  y: number;
  title: string;
  onPick: (ifName: string) => void;
  onClose: () => void;
}> = ({ device, vendor, usedPorts, x, y, title, onPick, onClose }) => {
  const ports = Object.values(device.interfaces).filter(
    (i) => i.kind === 'physical' && i.name !== 'Radio1' && i.name !== 'Wlan0',
  );
  const left = Math.max(8, Math.min(x, window.innerWidth - 220));
  const top = Math.max(8, Math.min(y, window.innerHeight - Math.min(ports.length * 30, 260) - 60));
  return (
    <div className="fixed inset-0 z-[900]" onPointerDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        className="absolute w-[200px] bg-white border border-[#cfd4d9] rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.18)] text-[12.5px]"
        style={{ left, top }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-1.5 border-b border-[#e4e7ea] bg-[#f5f6f8] rounded-t-md text-[#5a6067]">
          {device.name} · {title}
        </div>
        <div className="py-1 max-h-[260px] overflow-y-auto">
          {device.type === 'sta' && (
            <div className="px-3 py-2 text-[11.5px] text-[#5a6067] leading-relaxed">
              无线终端不接线：在终端里用 <span className="font-mono">ssid &lt;名称&gt;</span> 关联 AP 广播的 SSID 即可入网。
            </div>
          )}
          {ports.map((p) => {
            const used = usedPorts.has(p.name);
            return (
              <button
                key={p.name}
                disabled={used}
                className={`w-full flex items-center gap-2 px-3 py-[5px] text-left font-mono text-[12px] ${
                  used ? 'text-[#b3b9bf] cursor-default' : 'hover:bg-[#eaf3fd]'
                }`}
                onClick={() => {
                  onPick(p.name);
                  onClose();
                }}
              >
                <span className={`w-2 h-2 rounded-full ${used ? 'bg-[#c6cbd1]' : 'bg-[#e05252]'}`} />
                {formatIfShort(p.name, vendor)}
                {used && <span className="ml-auto text-[10.5px] font-sans">已连接</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- Device model flyout from left rail ---------- */

export interface FlyoutModel {
  type: Device['type'];
  model: string;
  desc: string;
}

export const DeviceFlyout: React.FC<{
  models: FlyoutModel[];
  anchorTop: number;
  onPick: (m: FlyoutModel) => void;
  onDragStart: (m: FlyoutModel, clientX: number, clientY: number) => void;
  onClose: () => void;
}> = ({ models, anchorTop, onPick, onDragStart, onClose }) => {
  return (
    <div className="fixed inset-0 z-[800]" onPointerDown={onClose}>
      <div
        className="absolute left-[100px] w-[230px] bg-white border border-[#cfd4d9] rounded-md shadow-[0_6px_20px_rgba(0,0,0,0.18)] py-1"
        style={{ top: Math.min(anchorTop, window.innerHeight - models.length * 52 - 16) }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-1 text-[11px] text-[#8a9199]">拖拽到工作台，或单击进入连续添加</div>
        {models.map((m) => (
          <div
            key={m.model}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              onDragStart(m, e.clientX, e.clientY);
            }}
            onClick={() => {
              onPick(m);
              onClose();
            }}
            className="flex items-center gap-2.5 px-3 py-2 cursor-grab hover:bg-[#eaf3fd] active:cursor-grabbing select-none"
            title={`拖拽 ${m.model} 到工作台`}
          >
            <HclDeviceTile type={m.type} model={m.model} running={false} size={30} />
            <span className="text-[12.5px] font-medium text-[#2f3437] font-mono">{m.model}</span>
            <span className="text-[11px] text-[#8a9199] ml-auto">{m.desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------- Modal shell ---------- */

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; width?: number }> = ({
  title,
  onClose,
  children,
  width = 560,
}) => (
  <div className="fixed inset-0 z-[950] bg-black/25 flex items-center justify-center" onPointerDown={onClose}>
    <div
      className="bg-white rounded-md border border-[#cfd4d9] shadow-[0_12px_40px_rgba(0,0,0,0.25)] max-h-[82vh] flex flex-col"
      style={{ width }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-[#e4e7ea] bg-[#f5f6f8] rounded-t-md">
        <span className="text-[12.5px] font-medium text-[#3c4043]">{title}</span>
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#e2e5e9] text-[#7a828a]" onClick={onClose}>
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="overflow-y-auto p-3.5 select-text">{children}</div>
    </div>
  </div>
);

/* ---------- Rename dialog ---------- */

export const RenameDialog: React.FC<{
  device: Device;
  onApply: (name: string) => void;
  onClose: () => void;
}> = ({ device, onApply, onClose }) => {
  const [name, setName] = useState(device.name);
  return (
    <Modal title={`重命名 - ${device.name}`} onClose={onClose} width={360}>
      <label className="block text-[12px] text-[#5a6067]">设备名称</label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) {
            onApply(name.trim());
            onClose();
          }
        }}
        className="mt-1 w-full border border-[#cfd4d9] rounded px-2.5 py-1.5 text-[13px] font-mono outline-none focus:border-[#1e88e5]"
      />
      <div className="mt-3 flex justify-end gap-2">
        <button className="px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] hover:bg-[#f2f4f6]" onClick={onClose}>
          取消
        </button>
        <button
          className="px-3 py-1.5 rounded bg-[#1e88e5] text-white text-[12.5px] hover:bg-[#1976d2] disabled:opacity-50"
          disabled={!name.trim()}
          onClick={() => {
            onApply(name.trim());
            onClose();
          }}
        >
          确定
        </button>
      </div>
    </Modal>
  );
};

/* ---------- Device config dialog ---------- */

export const ConfigDialog: React.FC<{
  device: Device;
  state: ComputedNetworkState;
  vendor: VendorMode;
  onUpdatePcConfig: (ip: string, mask: string, gateway: string) => void;
  onUpdateSta?: (ssid: string, dhcpClient: boolean) => void;
  onToggleInterfaceAdmin: (ifName: string) => void;
  onClose: () => void;
}> = ({ device, state, vendor, onUpdatePcConfig, onUpdateSta, onToggleInterfaceAdmin, onClose }) => {
  const [ip, setIp] = useState(device.pcConfig?.ip || '');
  const [mask, setMask] = useState(device.pcConfig?.mask || '255.255.255.0');
  const [gw, setGw] = useState(device.pcConfig?.gateway || '');
  const [ssid, setSsid] = useState(device.staSsid || '');
  const [dhcp, setDhcp] = useState(Boolean(device.dhcpClient));
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    setSsid(device.staSsid || '');
    setDhcp(Boolean(device.dhcpClient));
  }, [device.id, device.staSsid, device.dhcpClient]);

  useEffect(() => {
    setIp(device.pcConfig?.ip || '');
    setMask(device.pcConfig?.mask || '255.255.255.0');
    setGw(device.pcConfig?.gateway || '');
  }, [device.id, device.pcConfig?.ip, device.pcConfig?.mask, device.pcConfig?.gateway]);

  if (device.type === 'pc' || device.type === 'sta') {
    const lease = state.dhcpLeases[device.id];
    const assoc = state.wireless[device.id];
    return (
      <Modal title={`配置 - ${device.name}`} onClose={onClose} width={430}>
        <div className="space-y-2.5 text-[12.5px]">
          {device.type === 'sta' && (
            <>
              <div>
                <label className="block text-[#5a6067] text-[12px]">关联 SSID</label>
                <input value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="如 NetLab-WLAN"
                  className="mt-1 w-full border border-[#cfd4d9] rounded px-2.5 py-1.5 font-mono outline-none focus:border-[#1e88e5]" />
              </div>
              <label className="flex items-center gap-2 text-[#3c4043]">
                <input type="checkbox" checked={dhcp} onChange={(e) => setDhcp(e.target.checked)} />
                DHCP 自动获取地址（需同网段存在已启用的地址池）
              </label>
              <div className="text-[11.5px] text-[#5a6067]">
                关联状态：{assoc ? `已关联 AP（SSID ${assoc.ssid}）` : '未关联'}
                {lease && ` · 租约 ${lease.ip}/${lease.mask}${lease.gateway ? ` 网关 ${lease.gateway}` : ''}`}
              </div>
            </>
          )}
          <div>
            <label className="block text-[#5a6067] text-[12px]">IPv4 地址</label>
            <input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="如 192.168.1.10"
              className="mt-1 w-full border border-[#cfd4d9] rounded px-2.5 py-1.5 font-mono outline-none focus:border-[#1e88e5]" />
          </div>
          <div>
            <label className="block text-[#5a6067] text-[12px]">子网掩码</label>
            <input value={mask} onChange={(e) => setMask(e.target.value)}
              className="mt-1 w-full border border-[#cfd4d9] rounded px-2.5 py-1.5 font-mono outline-none focus:border-[#1e88e5]" />
          </div>
          <div>
            <label className="block text-[#5a6067] text-[12px]">默认网关</label>
            <input value={gw} onChange={(e) => setGw(e.target.value)} placeholder="如 192.168.1.1"
              className="mt-1 w-full border border-[#cfd4d9] rounded px-2.5 py-1.5 font-mono outline-none focus:border-[#1e88e5]" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              className="px-3 py-1.5 rounded bg-[#1e88e5] text-white text-[12.5px] hover:bg-[#1976d2]"
              onClick={() => {
                if (device.type === 'sta' && onUpdateSta) onUpdateSta(ssid.trim(), dhcp);
                if (!dhcp) onUpdatePcConfig(ip.trim(), mask.trim(), gw.trim());
                setApplied(true);
                setTimeout(() => setApplied(false), 1500);
              }}
            >
              应用
            </button>
            {applied && <span className="text-[#2e7d32] text-[12px]">已生效</span>}
            <button className="ml-auto px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] hover:bg-[#f2f4f6]" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  const ifaces = Object.values(device.interfaces);
  return (
    <Modal title={`配置 - ${device.name}（${getDeviceModelLabel(device.type, vendor)}）`} onClose={onClose} width={640}>
      <table className="w-full text-[12px] border-collapse">
        <thead>
          <tr className="bg-[#f5f6f8] text-[#5a6067]">
            <th className="text-left px-2 py-1.5 border border-[#e4e7ea] font-medium">接口</th>
            <th className="text-left px-2 py-1.5 border border-[#e4e7ea] font-medium">物理状态</th>
            <th className="text-left px-2 py-1.5 border border-[#e4e7ea] font-medium">模式 / VLAN</th>
            <th className="text-left px-2 py-1.5 border border-[#e4e7ea] font-medium">IP 地址</th>
            <th className="text-left px-2 py-1.5 border border-[#e4e7ea] font-medium">管理</th>
          </tr>
        </thead>
        <tbody className="font-mono text-[11.5px]">
          {ifaces.map((iface) => {
            const up = Boolean(state.interfaceUp[device.id]?.[iface.name]);
            return (
              <tr key={iface.name}>
                <td className="px-2 py-1.5 border border-[#e4e7ea]">{formatIfShort(iface.name, vendor)}</td>
                <td className="px-2 py-1.5 border border-[#e4e7ea]">
                  <span className={`px-1.5 py-0.5 rounded text-[10.5px] font-sans ${up ? 'bg-[#e6f4e6] text-[#2e7d32]' : 'bg-[#f1f2f4] text-[#8a9199]'}`}>
                    {up ? 'UP' : 'DOWN'}
                  </span>
                </td>
                <td className="px-2 py-1.5 border border-[#e4e7ea] font-sans">
                  {iface.kind === 'physical'
                    ? iface.linkMode === 'route'
                      ? '三层路由'
                      : iface.linkMode === 'access'
                        ? `Access · VLAN ${iface.pvid}`
                        : `Trunk · ${iface.allowedVlans.join(',') || '-'}`
                    : iface.kind === 'vlanif'
                      ? `VLAN ${iface.vlanTag} 虚接口`
                      : `子接口 · VLAN ${iface.vlanTag ?? '-'}`}
                </td>
                <td className="px-2 py-1.5 border border-[#e4e7ea]">{iface.ip ? `${iface.ip} / ${iface.mask}` : '-'}</td>
                <td className="px-2 py-1.5 border border-[#e4e7ea] font-sans">
                  {iface.kind === 'physical' && (
                    <button
                      className={`px-2 py-0.5 rounded border text-[11px] ${
                        iface.adminUp
                          ? 'border-[#cfd4d9] hover:bg-[#f2f4f6] text-[#5a6067]'
                          : 'border-[#1e88e5] text-[#1e88e5] hover:bg-[#eaf3fd]'
                      }`}
                      onClick={() => onToggleInterfaceAdmin(iface.name)}
                    >
                      {iface.adminUp ? '关闭端口' : '开启端口'}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-3 flex justify-end">
        <button className="px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] hover:bg-[#f2f4f6]" onClick={onClose}>
          关闭
        </button>
      </div>
    </Modal>
  );
};

/* ---------- Unsaved-canvas reminder ---------- */

export const SaveReminderDialog: React.FC<{
  reason: string;
  onExportAndContinue: () => void;
  onContinue: () => void;
  onCancel: () => void;
}> = ({ reason, onExportAndContinue, onContinue, onCancel }) => (
  <Modal title="保存画布提醒" onClose={onCancel} width={420}>
    <div className="text-[12.5px] text-[#3c4043] leading-relaxed">
      {reason}当前画布存在<b>未导出的改动</b>。导出为 JSON 工程文件后，下次可通过“打开工程”恢复全部设备、连线与配置。
    </div>
    <div className="mt-4 flex justify-end gap-2">
      <button className="px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] hover:bg-[#f2f4f6]" onClick={onCancel}>
        取消
      </button>
      <button className="px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] text-[#c0392b] hover:bg-[#fdecec]" onClick={onContinue}>
        不保存，继续
      </button>
      <button className="px-3 py-1.5 rounded bg-[#1e88e5] text-white text-[12.5px] hover:bg-[#1976d2]" onClick={onExportAndContinue}>
        导出并继续
      </button>
    </div>
  </Modal>
);

/* ---------- Settings dialog (eNSP / HCL-style options) ---------- */

const SettingRow: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <div className="flex items-center justify-between gap-3 py-1.5">
    <div className="text-[12.5px] text-[#3c4043]">
      {label}
      {hint && <div className="text-[11px] text-[#8a9199]">{hint}</div>}
    </div>
    {children}
  </div>
);

const Check: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <input type="checkbox" className="w-4 h-4 accent-[#1e88e5]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
);

const Select: React.FC<{ value: string; options: [string, string][]; onChange: (v: string) => void }> = ({ value, options, onChange }) => (
  <select
    className="border border-[#cfd4d9] rounded px-1.5 py-1 text-[12px] bg-white text-[#3c4043]"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {options.map(([v, l]) => (
      <option key={v} value={v}>{l}</option>
    ))}
  </select>
);

export const SettingsDialog: React.FC<{
  settings: NetlabSettings;
  onChange: (patch: Partial<NetlabSettings>) => void;
  onClose: () => void;
}> = ({ settings, onChange, onClose }) => (
  <Modal title="设置" onClose={onClose} width={460}>
    <div className="text-[11.5px] font-medium text-[#5a6067] border-b border-[#e4e7ea] pb-1 mb-1">界面显示</div>
    <SettingRow label="显示网格"><Check checked={settings.showGrid} onChange={(v) => onChange({ showGrid: v })} /></SettingRow>
    <SettingRow label="显示接口名"><Check checked={settings.showIfLabels} onChange={(v) => onChange({ showIfLabels: v })} /></SettingRow>
    <SettingRow label="显示设备名"><Check checked={settings.showDeviceNames} onChange={(v) => onChange({ showDeviceNames: v })} /></SettingRow>
    <div className="text-[11.5px] font-medium text-[#5a6067] border-b border-[#e4e7ea] pb-1 mb-1 mt-3">终端</div>
    <SettingRow label="字号">
      <Select
        value={String(settings.termFontSize)}
        options={[['12', '12'], ['12.5', '12.5（默认）'], ['14', '14'], ['16', '16']]}
        onChange={(v) => onChange({ termFontSize: Number(v) })}
      />
    </SettingRow>
    <SettingRow label="配色">
      <Select
        value={settings.termTheme}
        options={[['dark', '黑底灰字（默认）'], ['green', '黑底绿字'], ['light', '白底黑字']]}
        onChange={(v) => onChange({ termTheme: v as NetlabSettings['termTheme'] })}
      />
    </SettingRow>
    <SettingRow label="日志保留行数" hint="超出后丢弃最早的输出">
      <Select
        value={String(settings.termLogLimit)}
        options={[['200', '200'], ['500', '500（默认）'], ['1000', '1000'], ['0', '不限']]}
        onChange={(v) => onChange({ termLogLimit: Number(v) })}
      />
    </SettingRow>
    <div className="text-[11.5px] font-medium text-[#5a6067] border-b border-[#e4e7ea] pb-1 mb-1 mt-3">工程与提醒</div>
    <SettingRow label="启动时恢复上次画布" hint="关闭后每次空白启动，且不自动留存画布；下次启动生效">
      <Check checked={settings.restoreLastCanvas} onChange={(v) => onChange({ restoreLastCanvas: v })} />
    </SettingRow>
    <SettingRow label="关闭前提醒保存未保存改动">
      <Check checked={settings.closeReminder} onChange={(v) => onChange({ closeReminder: v })} />
    </SettingRow>
    <div className="mt-3 text-[11px] text-[#8a9199]">设置保存在本机浏览器 / 桌面壳本地存储，除“恢复上次画布”外即时生效。</div>
    <div className="mt-3 flex justify-end">
      <button className="px-3 py-1.5 rounded border border-[#cfd4d9] text-[12.5px] hover:bg-[#f2f4f6]" onClick={onClose}>
        关闭
      </button>
    </div>
  </Modal>
);