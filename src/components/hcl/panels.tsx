import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, ChevronDown, ChevronRight, ArrowRight, Play, Square } from 'lucide-react';
import { ComputedNetworkState, Device, InterfaceConfig, PingResult, Topology, VendorMode } from '../../engine/types';
import { formatHclIfLabel, formatIfShort } from '../../engine/vendor';
import { LabDefinition, LabCheck, getVendorHintLines } from '../../data/labs';
import { CapturedPacket } from '../../engine/capture';

const SectionHeader: React.FC<{ title: string; extra?: React.ReactNode }> = ({ title, extra }) => (
  <div className="h-7 shrink-0 flex items-center justify-between px-2.5 bg-[#f0f2f4] border-b border-[#dfe3e7] text-[12px] font-medium text-[#3c4043]">
    {title}
    {extra}
  </div>
);

/* ---------- Sandbox: interface status + topology summary (HCL right dock) ---------- */

export const SandboxPanels: React.FC<{
  topology: Topology;
  state: ComputedNetworkState;
  vendor: VendorMode;
  bootingIds: Set<string>;
  selectedDeviceId: string | null;
  onSelectDevice: (id: string) => void;
  onDeviceContextMenu: (id: string, x: number, y: number) => void;
  onLinkContextMenu: (id: string, x: number, y: number) => void;
}> = ({ topology, state, vendor, bootingIds, selectedDeviceId, onSelectDevice, onDeviceContextMenu, onLinkContextMenu }) => {
  const devices = Object.values(topology.devices);
  const ifLabel = (c: string) => (vendor === 'h3c' ? formatHclIfLabel(c) : formatIfShort(c, vendor));

  const ifaceRows = devices.flatMap((d) =>
    Object.values(d.interfaces)
      .filter((i) => i.kind === 'physical' && i.name !== 'Radio1' && i.name !== 'Wlan0')
      .map((i) => ({ dev: d, iface: i, up: Boolean(state.interfaceUp[d.id]?.[i.name]) }))
  );

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="flex-1 min-h-0 flex flex-col border-b border-[#dfe3e7]">
        <SectionHeader title="接口状态" extra={<span className="text-[11px] text-[#8a9199] font-normal">{ifaceRows.filter((r) => r.up).length}/{ifaceRows.length} UP</span>} />
        <div className="flex-1 overflow-y-auto">
          {ifaceRows.length === 0 ? (
            <div className="p-3 text-[12px] text-[#8a9199]">从左侧拖入设备后，这里会显示接口状态。</div>
          ) : (
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-[#8a9199] text-left">
                  <th className="px-2.5 py-1 font-normal">设备名</th>
                  <th className="px-1 py-1 font-normal">接口</th>
                  <th className="px-2 py-1 font-normal">状态</th>
                </tr>
              </thead>
              <tbody>
                {ifaceRows.map((r) => (
                  <tr key={`${r.dev.id}-${r.iface.name}`} className="hover:bg-[#f5f8fb] cursor-pointer" onClick={() => onSelectDevice(r.dev.id)}>
                    <td className="px-2.5 py-[3px] text-[#3c4043]">{r.dev.name}</td>
                    <td className="px-1 py-[3px] font-mono text-[#5a6067]">{ifLabel(r.iface.name)}</td>
                    <td className="px-2 py-[3px]">
                      <span className={`inline-block w-2 h-2 rounded-full ${r.up ? 'bg-[#58b947]' : 'bg-[#c6cbd1]'}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="h-[46%] shrink-0 flex flex-col">
        <SectionHeader title="拓扑汇总" extra={<span className="text-[11px] text-[#8a9199] font-normal">{devices.length} 台设备 · {topology.links.length} 条连线</span>} />
        <div className="flex-1 overflow-y-auto py-1">
          {devices.length === 0 && <div className="px-3 py-2 text-[12px] text-[#8a9199]">工作台为空。</div>}
          {devices.map((d) => {
            const running = d.running !== false;
            const booting = bootingIds.has(d.id);
            return (
              <div
                key={d.id}
                className={`flex items-center gap-2 px-2.5 py-[4px] text-[12px] cursor-pointer ${
                  d.id === selectedDeviceId ? 'bg-[#eaf3fd]' : 'hover:bg-[#f5f8fb]'
                }`}
                onClick={() => onSelectDevice(d.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onDeviceContextMenu(d.id, e.clientX, e.clientY);
                }}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${booting ? 'bg-[#e6a23c]' : running ? 'bg-[#58b947]' : 'bg-[#c6cbd1]'}`} />
                <span className="text-[#3c4043] truncate">{d.name}</span>
                <span className="ml-auto text-[10.5px] text-[#8a9199]">{booting ? '启动中' : running ? '运行' : '停止'}</span>
              </div>
            );
          })}
          {topology.links.length > 0 && <div className="mt-1 mx-2.5 border-t border-[#eef0f2]" />}
          {topology.links.map((l) => {
            const a = topology.devices[l.fromDeviceId];
            const b = topology.devices[l.toDeviceId];
            if (!a || !b) return null;
            return (
              <div
                key={l.id}
                className="px-2.5 py-[3px] text-[11px] text-[#5a6067] hover:bg-[#f5f8fb] cursor-context-menu truncate"
                onContextMenu={(e) => {
                  e.preventDefault();
                  onLinkContextMenu(l.id, e.clientX, e.clientY);
                }}
                title="右键删除连线"
              >
                {a.name} <span className="font-mono">{ifLabel(l.fromIf)}</span>
                <span className="mx-1 text-[#b3b9bf]">↔</span>
                {b.name} <span className="font-mono">{ifLabel(l.toIf)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- Lab: tasks / checks / hints ---------- */

export interface LabCheckResult extends LabCheck {
  passed: boolean;
}

export const LabPanel: React.FC<{
  lab: LabDefinition;
  checks: LabCheckResult[];
  vendor: VendorMode;
  allPassed: boolean;
  hasNext: boolean;
  onNext: () => void;
  lastPing: PingResult | null;
}> = ({ lab, checks, vendor, allPassed, hasNext, onNext, lastPing }) => {
  const [showHints, setShowHints] = useState(true);
  const passedCount = checks.filter((c) => c.passed).length;

  const dedupPath = (hops: PingResult['hops']) => {
    const names: string[] = [];
    for (const h of hops) {
      if (names[names.length - 1] !== h.deviceName) names.push(h.deviceName);
    }
    return names.join(' → ');
  };

  return (
    <div className="h-full flex flex-col bg-white">
      <SectionHeader
        title="实验任务与验收"
        extra={<span className="text-[11px] text-[#8a9199] font-normal">{passedCount}/{checks.length} 已达成</span>}
      />
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-[12.5px]">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-[13px] text-[#2f3437]">第 {lab.number} 关 · {lab.title}</span>
            <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[#f0f2f4] text-[#5a6067]">{lab.difficulty}</span>
          </div>
          <p className="mt-1 text-[#5a6067] leading-relaxed">{lab.scenario}</p>
        </div>

        {allPassed && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-[#bfe3bf] bg-[#eef8ee] text-[#2e7d32]">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> 全部验收项已通过
            </span>
            {hasNext && (
              <button className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2e7d32] text-white text-[12px] hover:bg-[#256628]" onClick={onNext}>
                下一关 <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <div className="space-y-1">
          {checks.map((c) => (
            <div
              key={c.id}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${
                c.passed ? 'border-[#bfe3bf] bg-[#eef8ee] text-[#2e7d32]' : 'border-[#e4e7ea] bg-[#fafbfc] text-[#3c4043]'
              }`}
            >
              {c.passed ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Circle className="w-4 h-4 text-[#c6cbd1] shrink-0" />}
              <span>{c.label}</span>
            </div>
          ))}
        </div>

        {lastPing && (
          <div className="rounded border border-[#e4e7ea] bg-[#fafbfc] px-2.5 py-2 text-[11.5px] text-[#5a6067] space-y-0.5">
            <div className="font-medium text-[#3c4043]">
              最近测试：{lastPing.sourceIp || '?'} → {lastPing.targetIp}
              <span className={lastPing.success ? 'text-[#2e7d32] ml-1.5' : 'text-[#c0392b] ml-1.5'}>
                {lastPing.success ? `通（${lastPing.rttMs} ms）` : '不通'}
              </span>
            </div>
            <div>去程：{dedupPath(lastPing.hops.filter((h) => h.direction === 'forward')) || '-'}</div>
            {lastPing.success && <div>回程：{dedupPath(lastPing.hops.filter((h) => h.direction === 'reply')) || '-'}</div>}
            {!lastPing.success && <div className="text-[#b26a00]">{lastPing.beginnerTip}</div>}
          </div>
        )}

        <div className="rounded border border-[#e4e7ea] overflow-hidden">
          <button
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-[#fafbfc] hover:bg-[#f2f4f6] text-left text-[#3c4043]"
            onClick={() => setShowHints((v) => !v)}
          >
            <span className="flex items-center gap-1.5">
              {showHints ? <ChevronDown className="w-3.5 h-3.5 text-[#8a9199]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#8a9199]" />}
              分步实验指导（华三 Comware）
            </span>
            <span className="text-[10.5px] text-[#8a9199]">{showHints ? '收起' : '展开'}</span>
          </button>
          {showHints && (
            <div className="px-2.5 pb-2.5 pt-1.5 space-y-2.5 border-t border-[#eef0f2]">
              {lab.hints.map((step, i) => {
                const lines = getVendorHintLines(step, vendor);
                const cleanCmds = lines
                  .map((l) => l.replace(/\s*#.*$/, '').trim())
                  .filter(Boolean)
                  .join('\n');
                return (
                  <div key={i}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11.5px] font-medium text-[#1565c0]">{step.title}</span>
                      {cleanCmds && (
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(cleanCmds)}
                          className="shrink-0 px-1.5 py-0.5 rounded border border-[#dfe3e7] bg-white hover:bg-[#f2f4f6] text-[10px] text-[#5a6067] cursor-pointer"
                          title="复制本步纯净命令（不含注释）"
                        >
                          复制命令
                        </button>
                      )}
                    </div>
                    <pre className="p-2 rounded bg-[#f5f6f8] border border-[#e4e7ea] font-mono text-[11px] text-[#3c4043] overflow-x-auto leading-relaxed whitespace-pre-wrap">
                      {lines.join('\n')}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- Device inspector: config / routes / VLAN / ACL / NAT read-write pane ---------- */

const MODEL_OF: Record<Device['type'], string> = {
  router: 'MSR36-20',
  'l2-switch': 'S5820',
  'l3-switch': 'S6850',
  pc: 'PC',
  firewall: 'F1060',
  ac: 'WX3024H',
  ap: 'WA4320',
  sta: 'Phone',
};

const InspectSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="border-b border-[#eef0f2]">
    <div className="px-2.5 py-1 bg-[#f0f2f4] text-[11.5px] font-medium text-[#3c4043]">{title}</div>
    <div className="px-2.5 py-2">{children}</div>
  </div>
);

const IfRow: React.FC<{
  iface: InterfaceConfig;
  up: boolean;
  vendor: VendorMode;
  onApply: (ip: string, mask: string) => void;
  onToggleAdmin: () => void;
}> = ({ iface, up, vendor, onApply, onToggleAdmin }) => {
  const [ip, setIp] = useState(iface.ip || '');
  const [mask, setMask] = useState(iface.mask || '');
  useEffect(() => {
    setIp(iface.ip || '');
    setMask(iface.mask || '');
  }, [iface.ip, iface.mask]);
  const label = vendor === 'h3c' ? formatHclIfLabel(iface.name) : formatIfShort(iface.name, vendor);
  const dirty = ip !== (iface.ip || '') || mask !== (iface.mask || '');
  return (
    <div className="py-1.5 border-b border-[#f2f4f6] last:border-0">
      <div className="flex items-center gap-1.5 text-[11.5px]">
        <span className={`w-2 h-2 rounded-full shrink-0 ${up ? 'bg-[#58b947]' : 'bg-[#c6cbd1]'}`} />
        <span className="font-mono text-[#3c4043]">{label}</span>
        <span className="text-[10px] text-[#8a9199]">{iface.kind === 'physical' ? '物理' : iface.kind === 'vlanif' ? 'VLANIF' : '子接口'}</span>
        <button
          className={`ml-auto px-1.5 py-[1px] rounded border text-[10.5px] ${
            iface.adminUp
              ? 'border-[#dfe3e7] text-[#5a6067] hover:bg-[#f2f4f6]'
              : 'border-[#e6c8c8] text-[#c0392b] bg-[#fdf3f3]'
          }`}
          title={iface.adminUp ? '相当于 shutdown' : '相当于 undo shutdown'}
          onClick={onToggleAdmin}
        >
          {iface.adminUp ? '关闭端口' : '已 shutdown'}
        </button>
      </div>
      {iface.kind === 'physical' && iface.linkMode !== 'route' && (
        <div className="mt-0.5 text-[10.5px] text-[#8a9199] font-mono">
          {iface.linkMode} · pvid {iface.pvid}
          {iface.linkMode !== 'access' && ` · allowed ${iface.allowedVlans.join(',') || '-'}`}
        </div>
      )}
      {(iface.kind !== 'physical' || iface.linkMode === 'route') && (
        <div className="mt-1 flex flex-col gap-1">
          <input
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            placeholder="IP 地址"
            className="w-full px-1 py-[2px] rounded border border-[#dfe3e7] font-mono text-[11px] text-[#3c4043] focus:border-[#1e88e5] outline-none"
            spellCheck={false}
          />
          <div className="flex items-center gap-1">
            <input
              value={mask}
              onChange={(e) => setMask(e.target.value)}
              placeholder="掩码"
              className="flex-1 min-w-0 px-1 py-[2px] rounded border border-[#dfe3e7] font-mono text-[11px] text-[#3c4043] focus:border-[#1e88e5] outline-none"
              spellCheck={false}
            />
            <button
              className={`px-1.5 py-[2px] rounded text-[10.5px] ${dirty ? 'bg-[#1e88e5] text-white hover:bg-[#1876cc]' : 'bg-[#f0f2f4] text-[#b3b9bf] cursor-default'}`}
              disabled={!dirty}
              onClick={() => onApply(ip.trim(), mask.trim())}
            >
              应用
            </button>
          </div>
        </div>
      )}
      {iface.natOutboundAcl != null && (
        <div className="mt-0.5 text-[10.5px] text-[#b26a00]">NAT outbound（Easy IP，ACL {iface.natOutboundAcl}）</div>
      )}
    </div>
  );
};

export const DeviceInspector: React.FC<{
  device: Device | null;
  topology: Topology;
  state: ComputedNetworkState;
  vendor: VendorMode;
  bootingIds: Set<string>;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onSetIfIp: (id: string, ifName: string, ip: string, mask: string) => void;
  onToggleIfAdmin: (id: string, ifName: string) => void;
  onSetPcConfig: (id: string, ip: string, mask: string, gateway: string) => void;
}> = ({ device, topology, state, vendor, bootingIds, onStart, onStop, onSetIfIp, onToggleIfAdmin, onSetPcConfig }) => {
  const [pcIp, setPcIp] = useState('');
  const [pcMask, setPcMask] = useState('');
  const [pcGw, setPcGw] = useState('');
  useEffect(() => {
    setPcIp(device?.pcConfig?.ip || '');
    setPcMask(device?.pcConfig?.mask || '');
    setPcGw(device?.pcConfig?.gateway || '');
  }, [device?.id, device?.pcConfig?.ip, device?.pcConfig?.mask, device?.pcConfig?.gateway]);

  if (!device) {
    return (
      <div className="h-full flex items-center justify-center bg-white p-4 text-[12px] text-[#8a9199] text-center">
        单击画布中的设备，<br />在这里查看与修改它的配置。
      </div>
    );
  }

  const running = device.running !== false;
  const booting = bootingIds.has(device.id);
  const ifaces = Object.values(device.interfaces);
  const routes = state.routingTables[device.id] || [];
  const neighbors = state.ospfNeighbors[device.id] || [];
  const aclIds = Object.keys(device.acls).map(Number).sort((a, b) => a - b);
  const isSwitch = device.type === 'l2-switch' || device.type === 'l3-switch';
  const pcDirty =
    pcIp !== (device.pcConfig?.ip || '') || pcMask !== (device.pcConfig?.mask || '') || pcGw !== (device.pcConfig?.gateway || '');

  return (
    <div className="h-full overflow-y-auto bg-white text-[12px] select-text">
      <InspectSection title="基本信息">
        <div className="space-y-1 text-[11.5px]">
          <div className="flex justify-between gap-2"><span className="text-[#8a9199] shrink-0">名称</span><span className="text-[#3c4043] font-medium min-w-0 text-right break-all">{device.name}</span></div>
          <div className="flex justify-between gap-2"><span className="text-[#8a9199] shrink-0">型号</span><span className="font-mono text-[#3c4043] min-w-0 text-right break-all">{device.model || MODEL_OF[device.type]}</span></div>
          <div className="flex justify-between gap-2"><span className="text-[#8a9199] shrink-0">平台</span><span className="text-[#3c4043] min-w-0 text-right break-all">{vendor === 'huawei' ? '华为 VRP' : '华三 Comware'}</span></div>
          <div className="flex justify-between items-center">
            <span className="text-[#8a9199]">状态</span>
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${booting ? 'bg-[#e6a23c]' : running ? 'bg-[#58b947]' : 'bg-[#c6cbd1]'}`} />
              <span className="text-[#3c4043]">{booting ? '启动中' : running ? '运行' : '停止'}</span>
              <button
                className="ml-1 flex items-center gap-1 px-1.5 py-[1px] rounded border border-[#dfe3e7] text-[10.5px] text-[#2e7d32] hover:bg-[#eef8ee] disabled:opacity-40"
                disabled={running || booting}
                onClick={() => onStart(device.id)}
              >
                <Play className="w-3 h-3" /> 启动
              </button>
              <button
                className="flex items-center gap-1 px-1.5 py-[1px] rounded border border-[#dfe3e7] text-[10.5px] text-[#c0392b] hover:bg-[#fdf3f3] disabled:opacity-40"
                disabled={!running}
                onClick={() => onStop(device.id)}
              >
                <Square className="w-3 h-3" /> 停止
              </button>
            </span>
          </div>
        </div>
      </InspectSection>

      {device.type === 'pc' && (
        <InspectSection title="PC 地址配置">
          <div className="space-y-1">
            {([['IP', pcIp, setPcIp], ['掩码', pcMask, setPcMask], ['网关', pcGw, setPcGw]] as const).map(([label, val, set]) => (
              <div key={label} className="flex items-center gap-1.5">
                <span className="w-8 text-[10.5px] text-[#8a9199]">{label}</span>
                <input
                  value={val}
                  onChange={(e) => set(e.target.value)}
                  className="flex-1 px-1 py-[2px] rounded border border-[#dfe3e7] font-mono text-[11px] focus:border-[#1e88e5] outline-none"
                  spellCheck={false}
                />
              </div>
            ))}
            <button
              className={`w-full mt-1 py-1 rounded text-[11px] ${pcDirty ? 'bg-[#1e88e5] text-white hover:bg-[#1876cc]' : 'bg-[#f0f2f4] text-[#b3b9bf] cursor-default'}`}
              disabled={!pcDirty}
              onClick={() => onSetPcConfig(device.id, pcIp.trim(), pcMask.trim(), pcGw.trim())}
            >
              应用配置
            </button>
          </div>
        </InspectSection>
      )}

      <InspectSection title={`接口配置（${ifaces.length}）`}>
        {ifaces.map((iface) => {
          // PC Eth0 has a single source of truth: pcConfig / DHCP lease, mirrored to the iface store
          const isPcEth = device.type === 'pc' && iface.name === 'Eth0';
          const lease = state.dhcpLeases[device.id];
          const shown = isPcEth
            ? { ...iface, ip: lease?.ip || device.pcConfig?.ip || iface.ip, mask: lease?.mask || device.pcConfig?.mask || iface.mask }
            : iface;
          return (
            <IfRow
              key={iface.name}
              iface={shown}
              up={Boolean(state.interfaceUp[device.id]?.[iface.name])}
              vendor={vendor}
              onApply={(ip, mask) =>
                isPcEth
                  ? onSetPcConfig(device.id, ip, mask, device.pcConfig?.gateway || '')
                  : onSetIfIp(device.id, iface.name, ip, mask)
              }
              onToggleAdmin={() => onToggleIfAdmin(device.id, iface.name)}
            />
          );
        })}
      </InspectSection>

      {routes.length > 0 && (
        <InspectSection title={`路由表（${routes.length}）`}>
          <table className="w-full text-[10.5px] font-mono">
            <thead>
              <tr className="text-[#8a9199] text-left">
                <th className="py-0.5 font-normal">目的网段</th>
                <th className="font-normal">协议</th>
                <th className="font-normal">下一跳</th>
                <th className="font-normal">出接口</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((r, i) => (
                <tr key={i} className={r.active ? 'text-[#3c4043]' : 'text-[#b3b9bf] line-through'}>
                  <td className="py-[2px]">{r.destination}/{r.prefixLen}</td>
                  <td>{r.protocol}</td>
                  <td>{r.nextHop}</td>
                  <td>{r.outIf ? (vendor === 'h3c' ? formatHclIfLabel(r.outIf) : formatIfShort(r.outIf, vendor)) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </InspectSection>
      )}

      {isSwitch && Object.keys(device.vlans).length > 0 && (
        <InspectSection title="VLAN">
          <div className="flex flex-wrap gap-1">
            {Object.values(device.vlans).map((v) => (
              <span key={v.id} className="px-1.5 py-[1px] rounded bg-[#f0f2f4] border border-[#e4e7ea] font-mono text-[10.5px] text-[#3c4043]">
                {v.id}{v.name ? ` ${v.name}` : ''}
              </span>
            ))}
          </div>
        </InspectSection>
      )}

      {device.ospf && (
        <InspectSection title="OSPF">
          <div className="space-y-0.5 text-[11px] font-mono text-[#3c4043]">
            <div>进程 {device.ospf.processId} · Router-ID {state.ospfRouterIds[device.id] || device.ospf.routerId || '-'}</div>
            {device.ospf.networks.map((n, i) => (
              <div key={i} className="text-[#5a6067]">network {n.network} {n.wildcard} area {n.area}</div>
            ))}
            {neighbors.length > 0 && (
              <div className="pt-1 space-y-0.5">
                {neighbors.map((n, i) => (
                  <div key={i} className={n.state === 'Full' ? 'text-[#2e7d32]' : 'text-[#b26a00]'}>
                    邻居 {n.routerId} · {n.state}{n.reason ? `（${n.reason}）` : ''}
                  </div>
                ))}
              </div>
            )}
          </div>
        </InspectSection>
      )}

      {aclIds.length > 0 && (
        <InspectSection title="ACL">
          <div className="space-y-1 font-mono text-[10.5px] text-[#3c4043]">
            {aclIds.map((id) => (
              <div key={id}>
                <div className="text-[#8a9199]">ACL {id}</div>
                {device.acls[id].map((r) => (
                  <div key={r.id} className={r.action === 'deny' ? 'text-[#c0392b]' : ''}>
                    rule {r.id} {r.action} source {r.source}{r.wildcard ? ` ${r.wildcard}` : ''}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </InspectSection>
      )}

      {device.type === 'sta' && (
        <InspectSection title="无线终端">
          <div className="space-y-1 text-[11px] text-[#3c4043]">
            <div className="flex justify-between"><span className="text-[#8a9199]">SSID</span><span className="font-mono">{device.staSsid || '(未设置)'}</span></div>
            <div className="flex justify-between">
              <span className="text-[#8a9199]">关联</span>
              <span className={state.wireless[device.id] ? 'text-[#2e7d32]' : 'text-[#b26a00]'}>
                {state.wireless[device.id] ? `已关联 ${topology.devices[state.wireless[device.id].apId]?.name || 'AP'}` : '未关联'}
              </span>
            </div>
            <div className="flex justify-between"><span className="text-[#8a9199]">地址模式</span><span>{device.dhcpClient ? 'DHCP' : '静态'}</span></div>
            {state.dhcpLeases[device.id] && (
              <div className="flex justify-between">
                <span className="text-[#8a9199]">租约</span>
                <span className="font-mono">{state.dhcpLeases[device.id].ip}/{state.dhcpLeases[device.id].mask}</span>
              </div>
            )}
            <div className="text-[10.5px] text-[#8a9199]">终端命令：ssid &lt;名称&gt; / ipconfig dhcp / ipconfig</div>
          </div>
        </InspectSection>
      )}

      {device.type === 'ap' && (
        <InspectSection title="Fit AP 状态">
          <div className="space-y-1 text-[11px] text-[#3c4043]">
            <div className="flex justify-between"><span className="text-[#8a9199]">序列号</span><span className="font-mono">{device.serialId || '-'}</span></div>
            <div className="flex justify-between">
              <span className="text-[#8a9199]">上线</span>
              <span className={state.apOnline[device.id]?.online ? 'text-[#2e7d32]' : 'text-[#b26a00]'}>
                {state.apOnline[device.id]?.online ? `已上线（AC ${topology.devices[state.apOnline[device.id].acId || '']?.name || '-'}）` : state.apOnline[device.id]?.reason || '未上线'}
              </span>
            </div>
            {Object.entries(state.radioUp[device.id] || {}).map(([n, r]) => (
              <div key={n} className="flex justify-between">
                <span className="text-[#8a9199]">Radio {n}</span>
                <span className={r.up ? 'text-[#2e7d32]' : 'text-[#8a9199]'}>{r.up ? `广播 ${r.ssid || '-'}` : '关闭'}</span>
              </div>
            ))}
            <div className="text-[10.5px] text-[#8a9199]">配置在 AC 上完成：wlan ap / serial-id / radio 1 / service-template</div>
          </div>
        </InspectSection>
      )}

      {device.type === 'ac' && device.wlan && (
        <InspectSection title="WLAN 配置">
          <div className="space-y-1 text-[11px] font-mono text-[#3c4043]">
            <div>auto-ap {device.wlan.autoAp ? 'enable' : 'disable'}</div>
            {Object.values(device.wlan.serviceTemplates).map((st) => (
              <div key={st.id} className={st.enabled ? '' : 'text-[#b3b9bf]'}>
                service-template {st.id} · ssid {st.ssid || '-'} · {st.enabled ? 'enable' : 'disable'}
              </div>
            ))}
            {Object.values(device.wlan.aps).map((ap) => {
              const apDev = Object.values(topology.devices).find((d) => d.type === 'ap' && d.serialId === ap.serialId);
              const online = apDev ? state.apOnline[apDev.id]?.online : false;
              return (
                <div key={ap.name}>
                  ap {ap.name} · {ap.model || '-'} · serial {ap.serialId || '-'} ·{' '}
                  <span className={online ? 'text-[#2e7d32]' : 'text-[#b26a00]'}>{online ? 'online' : 'offline'}</span>
                  {Object.entries(ap.radios).map(([n, r]) => (
                    <div key={n} className="pl-3 text-[#5a6067]">
                      radio {n} {r.enabled ? 'enable' : 'disable'} · st {r.serviceTemplate ?? '-'}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </InspectSection>
      )}

      {device.type === 'firewall' && (
        <InspectSection title="安全域与域间策略">
          <div className="space-y-1 text-[11px] font-mono text-[#3c4043]">
            {Object.entries(device.zones || {}).map(([z, ifs]) => (
              <div key={z}>
                <span className="text-[#8a9199]">{z}</span>：{ifs.length ? ifs.map((i) => (vendor === 'h3c' ? formatHclIfLabel(i) : formatIfShort(i, vendor))).join(', ') : '(空)'}
              </div>
            ))}
            {(device.securityPolicy || []).length === 0 && <div className="text-[#b26a00]">无域间规则：跨域流量默认拒绝</div>}
            {(device.securityPolicy || []).map((r) => (
              <div key={r.name} className={r.action === 'pass' ? 'text-[#2e7d32]' : 'text-[#c0392b]'}>
                rule {r.name} · {r.sourceZone || 'any'} → {r.destinationZone || 'any'} · {r.action}
                {r.sourceIp ? ` · src ${r.sourceIp}` : ''}{r.destinationIp ? ` · dst ${r.destinationIp}` : ''}
              </div>
            ))}
          </div>
        </InspectSection>
      )}

      {(device.type === 'router' || device.type === 'l3-switch' || device.type === 'ac') && device.dhcpPools && Object.keys(device.dhcpPools).length > 0 && (
        <InspectSection title="DHCP 地址池">
          <div className="space-y-1 text-[11px] font-mono text-[#3c4043]">
            <div className={device.dhcpEnabled ? 'text-[#2e7d32]' : 'text-[#b26a00]'}>dhcp {device.dhcpEnabled ? 'enable' : 'disable'}</div>
            {Object.values(device.dhcpPools).map((p) => (
              <div key={p.name}>
                pool {p.name} · {p.network ? `${p.network}/${p.mask}` : '(未设网段)'} · gw {p.gateway || '-'}
              </div>
            ))}
          </div>
        </InspectSection>
      )}

      <InspectSection title="连线">
        <div className="space-y-0.5 font-mono text-[10.5px] text-[#5a6067]">
          {topology.links
            .filter((l) => l.fromDeviceId === device.id || l.toDeviceId === device.id)
            .map((l) => {
              const mine = l.fromDeviceId === device.id ? l.fromIf : l.toIf;
              const otherId = l.fromDeviceId === device.id ? l.toDeviceId : l.fromDeviceId;
              const otherIf = l.fromDeviceId === device.id ? l.toIf : l.fromIf;
              const other = topology.devices[otherId];
              const fmt = (c: string) => (vendor === 'h3c' ? formatHclIfLabel(c) : formatIfShort(c, vendor));
              return (
                <div key={l.id}>
                  {fmt(mine)} ↔ {other?.name || '?'} {fmt(otherIf)}
                </div>
              );
            })}
          {topology.links.filter((l) => l.fromDeviceId === device.id || l.toDeviceId === device.id).length === 0 && (
            <div className="text-[#b3b9bf]">未连线</div>
          )}
        </div>
      </InspectSection>
    </div>
  );
};

/* ---------- Capture panel (HCL 抓包接口列表 habit, simulated packets) ---------- */

export const CapturePanel: React.FC<{
  packets: CapturedPacket[];
  captureEntries: { id: string; label: string }[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onStop: (linkId: string) => void;
  onExport: () => void;
  onClear: () => void;
}> = ({ packets, captureEntries, selectedId, onSelect, onStop, onExport, onClear }) => {
  const selected = packets.find((p) => p.id === selectedId) ?? null;
  return (
    <div className="h-full flex flex-col bg-white text-[12px]">
      <div className="shrink-0 px-2.5 py-2 border-b border-[#dfe3e7] space-y-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[#5a6067]">抓包接口</span>
          <button className="ml-auto px-2 py-0.5 rounded border border-[#cfd4d9] hover:bg-[#f2f4f6]" onClick={onExport} disabled={!packets.length}>
            导出 pcap
          </button>
          <button className="px-2 py-0.5 rounded border border-[#cfd4d9] hover:bg-[#f2f4f6]" onClick={onClear} disabled={!packets.length}>
            清空
          </button>
        </div>
        {captureEntries.length === 0 ? (
          <div className="text-[11.5px] text-[#8a9199] leading-relaxed">
            右键连线选“开始抓包”，或对无线终端右键选“抓包无线关联”；之后执行 ping / ipconfig dhcp 即记录模拟报文。导出的 pcap 可用本机 Wireshark 打开。
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            {captureEntries.map((c) => (
              <span key={c.id} className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#eaf3fd] border border-[#bcd7f5] text-[#1565c0] text-[11px]">
                {c.label}
                <button className="hover:text-[#c0392b]" title="停止抓包" onClick={() => onStop(c.id)}>×</button>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto hcl-terminal-scroll">
        <table className="w-full table-fixed border-collapse text-[11.5px]">
          <thead className="sticky top-0 bg-[#f5f6f8] text-[#5a6067]">
            <tr>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium w-8">No.</th>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium w-16">Time</th>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium">Source</th>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium">Destination</th>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium w-14">Proto</th>
              <th className="text-left px-2 py-1 border-b border-[#e4e7ea] font-medium">Info</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {packets.map((p, rowIdx) => (
              <tr
                key={p.id}
                className={`cursor-pointer ${p.id === selectedId ? 'bg-[#dbeafe]' : 'hover:bg-[#f2f4f6]'} ${p.proto === 'ARP' ? 'text-[#8a6d1a]' : p.proto === 'DHCP' ? 'text-[#1565c0]' : 'text-[#3c4043]'}`}
                onClick={() => onSelect(p.id)}
              >
                <td className="px-2 py-[3px] border-b border-[#f0f2f4]">{rowIdx + 1}</td>
                <td className="px-2 py-[3px] border-b border-[#f0f2f4]">{(p.timeMs / 1000).toFixed(4)}</td>
                <td className="px-2 py-[3px] border-b border-[#f0f2f4] truncate" title={p.srcIp || p.srcMac}>{p.srcIp || p.srcMac}</td>
                <td className="px-2 py-[3px] border-b border-[#f0f2f4] truncate" title={p.dstIp || p.dstMac}>{p.dstIp || p.dstMac}</td>
                <td className="px-2 py-[3px] border-b border-[#f0f2f4]">{p.proto}</td>
                <td className="px-2 py-[3px] border-b border-[#f0f2f4] font-sans truncate" title={p.info}>{p.info}</td>
              </tr>
            ))}
            {packets.length === 0 && (
              <tr><td colSpan={6} className="px-2 py-3 text-[#b3b9bf] font-sans">暂无报文</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {selected && (
        <div className="shrink-0 max-h-[45%] overflow-y-auto border-t border-[#dfe3e7] bg-[#fbfbfc] px-2.5 py-2 select-text">
          <div className="text-[11px] text-[#8a9199] mb-1">{selected.linkLabel} · {selected.ifName}</div>
          {selected.layers.map((l, i) => (
            <div key={i} className="mb-1">
              <div className="text-[11.5px] font-medium text-[#3c4043]">{l.name}</div>
              <div className="pl-3 space-y-[1px]">
                {l.fields.filter(([, v]) => v !== '').map(([k, v], j) => (
                  <div key={j} className="text-[11px] text-[#5a6067] font-mono">{k}: {v}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};