import { describe, expect, it } from 'vitest';
import { autocompleteCli, createInitialSession, executeCliCommand, getCliHelpLines } from './cli';
import { getConnectedEndpoint } from './network';
import { LABS } from '../data/labs';
import type { Topology } from './types';

function topo(): Topology { return LABS[0].createTopology(); }

describe('CLI UX', () => {
  it('ambiguous abbreviation errors with candidates', () => {
    const r = executeCliCommand('s', topo(), 'r1', createInitialSession(), 'h3c');
    expect(r.lines.join('\n')).toContain('Ambiguous');
  });
  it('did-you-mean on typo', () => {
    const r = executeCliCommand('dispaly version', topo(), 'r1', createInitialSession(), 'h3c');
    expect(r.lines.join('\n')).toContain('display version');
  });
  it('pipe include filters display output', () => {
    const all = executeCliCommand('display current-configuration', topo(), 'r1', createInitialSession(), 'h3c');
    const filtered = executeCliCommand('display current-configuration | include ip address', topo(), 'r1', createInitialSession(), 'h3c');
    expect(filtered.lines.length).toBeLessThan(all.lines.length);
    expect(filtered.lines.every((l) => l.toLowerCase().includes('ip address'))).toBe(true);
  });
  it('contextual ? filters help', () => {
    const t = topo();
    const lines = getCliHelpLines(t.devices.r1, createInitialSession(), 'h3c', 'dis');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.trim().startsWith('display'))).toBe(true);
  });
  it('interface name completion', () => {
    const t = topo();
    const s = { ...createInitialSession(), view: 'system' as const };
    const r = autocompleteCli('interface G', t.devices.r1, s, 'h3c');
    expect(r.completed + r.suggestions.join(' ')).toContain('GE0/0/0');
  });
  it('fault-injected link drops interface', () => {
    const t = topo();
    const link = t.links[0];
    expect(getConnectedEndpoint(t, link.fromDeviceId, link.fromIf)).toBeTruthy();
    link.down = true;
    expect(getConnectedEndpoint(t, link.fromDeviceId, link.fromIf)).toBeNull();
  });
});
