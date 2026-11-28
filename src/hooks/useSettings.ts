import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS } from '../constants';
import type { AppSettings } from '../types';

const SETTINGS_KEY = 'inknote.settings.v1';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS } };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      shortcuts: {
        ...DEFAULT_SHORTCUTS,
        ...(parsed.shortcuts || {}),
      },
      laserDuration: Math.min(10000, Math.max(600, Number(parsed.laserDuration) || 2200)),
      smoothing: Math.min(0.8, Math.max(0, Number(parsed.smoothing) || 0)),
      eraserSize: Math.min(80, Math.max(4, Number(parsed.eraserSize) || 14)),
    };
  } catch {
    return { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS } };
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Settings are non-critical; keep working if storage is unavailable.
    }
  }, [settings]);

  return { settings, setSettings };
}
