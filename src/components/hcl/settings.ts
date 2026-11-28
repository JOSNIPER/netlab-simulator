/** Persisted workbench settings (eNSP/HCL-style options dialog). */
export interface NetlabSettings {
  showGrid: boolean;
  showIfLabels: boolean;
  showDeviceNames: boolean;
  termFontSize: number;
  termTheme: 'dark' | 'green' | 'light';
  /** max kept log entries per terminal; 0 = unlimited */
  termLogLimit: number;
  /** restore last canvas on startup; when off, start blank and skip auto-persist */
  restoreLastCanvas: boolean;
  closeReminder: boolean;
}

export const SETTINGS_KEY = 'netlab_settings_v1';

export const DEFAULT_SETTINGS: NetlabSettings = {
  showGrid: true,
  showIfLabels: true,
  showDeviceNames: true,
  termFontSize: 12.5,
  termTheme: 'dark',
  termLogLimit: 500,
  restoreLastCanvas: true,
  closeReminder: true,
};

export function loadSettings(): NetlabSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<NetlabSettings>) };
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: NetlabSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore storage errors
  }
}