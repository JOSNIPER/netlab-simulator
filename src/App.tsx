import { useEffect, useState } from 'react';
import { Topology, VendorMode } from './engine/types';
import { LABS, LAB_PACKS, LabPackId, SANDBOX_PRESETS } from './data/labs';
import { getHclDeviceName, getModelSpec } from './engine/vendor';
import { Workbench } from './components/hcl/Workbench';
import { CheatSheetModal } from './components/CheatSheetModal';
import { loadSettings } from './components/hcl/settings';
import { isValidTopology } from './engine/validate';

const STORAGE_SANDBOX_KEY = 'netlab_sandbox_topology_v1';
const STORAGE_PROGRESS_KEY = 'netlab_lab_progress_v1';

/** Convert a preset into an HCL-style project: model names, devices stopped. */
function toHclProject(topo: Topology): Topology {
  const counters: Record<string, number> = {};
  const devices: Topology['devices'] = {};
  for (const [id, d] of Object.entries(topo.devices)) {
    const key = getModelSpec(d.type, d.model).model;
    counters[key] = (counters[key] || 0) + 1;
    devices[id] = { ...d, name: getHclDeviceName(d.type, counters[key], d.model), running: false };
  }
  return { devices, links: topo.links };
}

function loadSandboxTopology(): Topology {
  if (!loadSettings().restoreLastCanvas) return { devices: {}, links: [] };
  try {
    const raw = localStorage.getItem(STORAGE_SANDBOX_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidTopology(parsed)) {
        // bootedAt was persisted; uptime must not include time the page was closed
        for (const d of Object.values(parsed.devices)) if (d.running !== false) d.bootedAt = Date.now();
        return parsed;
      }
      localStorage.removeItem(STORAGE_SANDBOX_KEY); // drop corrupt snapshot so the app can recover
    }
  } catch {
    // ignore storage errors
  }
  return toHclProject(SANDBOX_PRESETS[1].createTopology());
}

function loadPassedLabs(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // ignore
  }
  return new Set();
}

export function App() {
  const [mode, setMode] = useState<'sandbox' | 'lab'>('sandbox');
  const [vendor, setVendor] = useState<VendorMode>('h3c');
  const [activePackId, setActivePackId] = useState<LabPackId>('basic');
  const [activeLabId, setActiveLabId] = useState<string>(LAB_PACKS[0].labs[0].id);
  const [resetSignal, setResetSignal] = useState(0);

  const [labTopology, setLabTopology] = useState<Topology>(() => LABS[0].createTopology());
  const [sandboxTopology, setSandboxTopology] = useState<Topology>(loadSandboxTopology);
  const [passedLabIds, setPassedLabIds] = useState<Set<string>>(loadPassedLabs);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);

  useEffect(() => {
    if (!loadSettings().restoreLastCanvas) {
      try { localStorage.removeItem(STORAGE_SANDBOX_KEY); } catch { /* ignore */ }
      return;
    }
    try {
      localStorage.setItem(STORAGE_SANDBOX_KEY, JSON.stringify(sandboxTopology));
    } catch {
      // ignore storage errors
    }
  }, [sandboxTopology]);

  const activePack = LAB_PACKS.find((p) => p.id === activePackId) ?? LAB_PACKS[0];
  const activeLab = activePack.labs.find((l) => l.id === activeLabId) ?? activePack.labs[0];
  const activeTopology = mode === 'lab' ? labTopology : sandboxTopology;
  const setActiveTopology = (updater: Topology | ((prev: Topology) => Topology)) => {
    if (mode === 'lab') setLabTopology(updater);
    else setSandboxTopology(updater);
  };

  const handleSelectPack = (packId: LabPackId) => {
    if (packId === activePackId) return; // re-clicking must not wipe progress
    const pack = LAB_PACKS.find((p) => p.id === packId);
    if (!pack || !pack.labs.length) return;
    setActivePackId(packId);
    setActiveLabId(pack.labs[0].id);
    setLabTopology(pack.labs[0].createTopology());
    setResetSignal((n) => n + 1);
  };

  const handleSelectLab = (labId: string) => {
    if (labId === activeLabId) return; // re-clicking must not wipe progress
    const lab = LABS.find((l) => l.id === labId);
    if (!lab) return;
    setActiveLabId(labId);
    setLabTopology(lab.createTopology());
    setResetSignal((n) => n + 1);
  };

  const handleResetLab = () => {
    setLabTopology(activeLab.createTopology());
    setResetSignal((n) => n + 1);
  };

  const handleSwitchMode = (next: 'sandbox' | 'lab') => {
    setMode(next);
    setResetSignal((n) => n + 1);
  };

  const handleLabPassed = (labId: string) => {
    setPassedLabIds((prev) => {
      if (prev.has(labId)) return prev;
      const next = new Set(prev).add(labId);
      try {
        localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <div className="h-screen w-screen overflow-auto">
      <Workbench
        key={`${mode}-${activeLabId}-${resetSignal}`}
        mode={mode}
        vendor={vendor}
        topology={activeTopology}
        onTopologyChange={setActiveTopology}
        onSwitchMode={handleSwitchMode}
        onVendorChange={setVendor}
        onOpenCheatSheet={() => setCheatSheetOpen(true)}
        labs={activePack.labs}
        labPacks={LAB_PACKS}
        activePackId={activePackId}
        onSelectPack={handleSelectPack}
        activeLab={activeLab}
        passedLabIds={passedLabIds}
        onSelectLab={handleSelectLab}
        onResetLab={handleResetLab}
        onLabPassed={handleLabPassed}
      />
      <CheatSheetModal open={cheatSheetOpen} onClose={() => setCheatSheetOpen(false)} />
    </div>
  );
}

export default App;