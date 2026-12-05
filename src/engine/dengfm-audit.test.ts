// 严格核对：把邓方鸣实验里的每条命令逐条喂给 NetLab CLI 引擎（h3c 模式），记录报错与生效情况
import { describe, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { createDevice, resolveInterfaceName } from './vendor';
import { executeCliCommand, createInitialSession } from './cli';
import type { Topology } from './types';

const raw = JSON.parse(
  readFileSync(new URL('../../docs/dengfm-cmds.json', import.meta.url), 'utf-8')
) as Record<string, { url: string; promptLines: string[] }>;

// H3CNE-RS+ 范围
const SCOPE = [
  'H3C配置管理实验', 'Telnet配置实验', 'Vlan和Trunk实验', 'STP实验',
  '交换机端口安全实验', '链路聚合实验', 'DHCP实验', 'DHCP中继实验',
  '单臂路由实验', '三层交换实验', '静态路由实验', 'RIP实验',
  'OSPF实验', 'ACL实验', 'NAT实验', 'VLAN路由实验',
];

function makeTopo(): Topology {
  const devices: Topology['devices'] = {
    r1: createDevice('r1', 'router', 'R1', 0, 0, 'MSR36-20'),
    r2: createDevice('r2', 'router', 'R2', 100, 0, 'MSR36-20'),
    r3: createDevice('r3', 'router', 'R3', 200, 0, 'MSR36-20'),
    sw1: createDevice('sw1', 'l2-switch', 'SW1', 0, 100, 'S5820'),
    sw2: createDevice('sw2', 'l2-switch', 'SW2', 100, 100, 'S5820'),
    sw4: createDevice('sw4', 'l2-switch', 'SW4', 200, 100, 'S5820'),
    lsw1: createDevice('lsw1', 'l3-switch', 'SW1', 300, 100, 'S6850'),
    pc1: createDevice('pc1', 'pc', 'PC1', 0, 200),
  };
  return { devices, links: [] };
}

interface Row { cmd: string; view: string; error: string | null; accepted: boolean }

describe('dengfm coverage audit', () => {
  it('replays every command', () => {
    const report: Record<string, Row[]> = {};
    for (const title of SCOPE) {
      const entry = raw[title];
      if (!entry) { report[title] = []; continue; }
      const topo = makeTopo();
      let curTopo = topo;
      // 按设备名分组的会话
      const sessions: Record<string, ReturnType<typeof createInitialSession>> = {};
      const rows: Row[] = [];
      let lastDevice = 'r1';
      let cur = createInitialSession();
      for (const line of entry.promptLines) {
        const m = line.match(/^(?:<([\w\-\.]+)>|\[([\w\-\./]+)\])\s*(.*)$/);
        if (!m) continue;
        const devLabel = (m[1] || m[2]).split('-')[0];
        const cmd = m[3].trim();
        if (!cmd || cmd.startsWith('%')) continue; // 日志行
        const idMap: Record<string, string> = {
          R1: 'r1', R2: 'r2', R3: 'r3', R4: 'r1', R5: 'r2',
          SW1: 'sw1', SW2: 'sw2', SW4: 'sw4',
          H3C: /^(display|startup|reset|reboot|save)/.test(cmd) ? 'r1' : 'pc1',
          PC1: 'pc1', PC2: 'pc1', PC3: 'pc1', PCA: 'pc1', PCB: 'pc1',
        };
        const devId = idMap[devLabel] || 'r1';
        // 三层交换实验 / VLAN路由实验的 SW1 是三层交换
        const realId = (title === 'VLAN路由实验' || title === '三层交换实验') && devLabel === 'SW1' ? 'lsw1' : devId;
        if (realId !== lastDevice) {
          sessions[lastDevice] = cur;
          cur = sessions[realId] ?? createInitialSession();
          lastDevice = realId;
        }
        // 提示符 [SW1] / [R1] = 系统视图；带 '-' 的是子视图（引擎自身维护，不重置）
        const bracket = line.match(/^\[[\w\-./]+\]/)?.[0] ?? '';
        const isSystemPrompt = bracket !== '' && !bracket.includes('-');
        if (isSystemPrompt && cur.view !== 'system') {
          cur = { ...cur, view: 'system', currentIf: undefined, currentVlanId: undefined, currentAclId: undefined, currentOspfId: undefined, currentAreaId: undefined, currentPool: undefined };
        }
        // <R1> / <H3C> 尖括号提示符 = 用户视图（PC 设备除外）
        if (line.startsWith('<') && realId !== 'pc1' && cur.view !== 'user') {
          cur = { ...cur, view: 'user' };
        }
        // [R1-GigabitEthernet0/0] 等接口提示符：同步到接口视图
        const ifPrompt = bracket.match(/^\[[\w\-.]+?-(GigabitEthernet[\d/.]+|Vlan-interface\d+|Bridge-Aggregation\d+)\]$/i);
        if (ifPrompt) {
          const resolved = resolveInterfaceName(curTopo.devices[realId], ifPrompt[1]);
          if (resolved) {
            cur = { ...cur, view: 'interface', currentIf: resolved.canonical };
          }
        }
        // 其余子视图提示符同步（站点示例常跨视图直接跳，无 quit）
        const ripPrompt = bracket.match(/-rip-(\d+)\]$/);
        const luserPrompt = bracket.match(/-luser-(manage|network)-([\w]+)\]$/);
        const vtyPrompt = bracket.match(/-line-vty(\d+)-(\d+)\]$/);
        const poolPrompt = bracket.match(/-dhcp-pool-([\w]+)\]$/);
        const aclPrompt = bracket.match(/-acl-ipv4-(?:basic|adv)-(\d+)\]$/);
        const areaPrompt = bracket.match(/-ospf-(\d+)-area-([\d.]+)\]$/);
        const ospfPrompt = bracket.match(/-ospf-(\d+)\]$/);
        const vlanPrompt = bracket.match(/-vlan(\d+)\]$/);
        const natGroupPrompt = bracket.match(/-address-group-(\d+)\]$/);
        if (ripPrompt) cur = { ...cur, view: 'rip', currentRipId: Number(ripPrompt[1]) };
        else if (luserPrompt) cur = { ...cur, view: 'luser', currentUser: luserPrompt[2] };
        else if (vtyPrompt) cur = { ...cur, view: 'vty' };
        else if (poolPrompt) cur = { ...cur, view: 'dhcp-pool', currentPool: poolPrompt[1] };
        else if (aclPrompt) cur = { ...cur, view: 'acl', currentAclId: Number(aclPrompt[1]) };
        else if (areaPrompt) cur = { ...cur, view: 'ospf-area', currentOspfId: Number(areaPrompt[1]), currentAreaId: areaPrompt[2] };
        else if (ospfPrompt) cur = { ...cur, view: 'ospf', currentOspfId: Number(ospfPrompt[1]) };
        else if (vlanPrompt) cur = { ...cur, view: 'vlan', currentVlanId: Number(vlanPrompt[1]) };
        else if (natGroupPrompt) cur = { ...cur, view: 'nat-group', currentNatGroup: Number(natGroupPrompt[1]) };
        // 设备侧 ping（<H3C>ping）与 [PC1] 侧命令需要源 IP：预配
        if ((line.startsWith('<') && /^(ping|telnet|ftp)\s/.test(cmd)) || /^\[PC/.test(bracket)) {
          const dev = curTopo.devices[realId];
          const firstIf = Object.values(dev.interfaces)[0];
          if (dev.type === 'pc') {
            dev.pcConfig = { ip: '192.168.1.1', mask: '255.255.255.0', gateway: '192.168.1.254' };
          } else if (firstIf && !firstIf.ip) {
            firstIf.ip = '192.168.1.1';
            firstIf.mask = '255.255.255.0';
          }
        }
        const before = cur.view;
        const res = executeCliCommand(cmd, curTopo, realId, cur, 'h3c');
        curTopo = res.topology;
        cur = res.session;
        const errLine = res.lines.find((l) => /Error|Unrecognized|不是可识别|不支持|Wrong|用法/.test(l)) ?? null;
        rows.push({ cmd, view: before, error: errLine, accepted: !errLine });
      }
      report[title] = rows;
    }
    writeFileSync(new URL('../../docs/dengfm-audit-raw.json', import.meta.url), JSON.stringify(report, null, 1), 'utf-8');

    const lines: string[] = ['# 邓方鸣 H3CNE-RS+ 实验 × NetLab 命令适配核对', ''];
    let total = 0, ok = 0;
    for (const title of SCOPE) {
      const rows = report[title];
      const bad = rows.filter((r) => !r.accepted);
      total += rows.length; ok += rows.length - bad.length;
      lines.push(`## ${title}（${rows.length - bad.length}/${rows.length} 通过）`);
      lines.push(`来源：${raw[title].url}`);
      for (const r of rows) {
        lines.push(`- [${r.accepted ? 'PASS' : 'FAIL'}] (${r.view}) \`${r.cmd}\`${r.error ? ' → ' + r.error : ''}`);
      }
      lines.push('');
    }
    lines.push(`总计：${ok}/${total}`);
    writeFileSync(new URL('../../docs/dengfm-audit.md', import.meta.url), lines.join('\n'), 'utf-8');
    console.log(`audit done: ${ok}/${total}`);
  });
});
