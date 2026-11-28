import { useEffect, useState } from 'react';
import { DEFAULT_TOOL_STYLES } from '../constants';
import type { DrawTool, FillStyle, ToolStyles } from '../types';

const STYLES_KEY = 'inknote.toolStyles.v1';

function isFillStyle(value: unknown): value is FillStyle {
  return value === 'none' || value === 'solid' || value === 'soft' || value === 'hatch';
}

function loadStyles(): ToolStyles {
  try {
    const raw = localStorage.getItem(STYLES_KEY);
    if (!raw) return structuredClone(DEFAULT_TOOL_STYLES);
    const parsed = JSON.parse(raw) as Partial<ToolStyles>;
    const merged = structuredClone(DEFAULT_TOOL_STYLES);
    (Object.keys(merged) as DrawTool[]).forEach((tool) => {
      const current = parsed[tool];
      if (current && typeof current.color === 'string' && Number.isFinite(current.width)) {
        const next = {
          ...merged[tool],
          color: current.color,
          width: Math.max(0.5, Math.min(96, current.width)),
          opacity: Math.max(0.05, Math.min(1, Number(current.opacity) || 1)),
        };
        if (typeof current.fillColor === 'string') next.fillColor = current.fillColor;
        if (isFillStyle(current.fillStyle)) next.fillStyle = current.fillStyle;
        merged[tool] = next;
      }
    });
    return merged;
  } catch {
    return structuredClone(DEFAULT_TOOL_STYLES);
  }
}

export function useToolStyles() {
  const [styles, setStyles] = useState<ToolStyles>(loadStyles);

  useEffect(() => {
    try {
      localStorage.setItem(STYLES_KEY, JSON.stringify(styles));
    } catch {
      // Non-critical.
    }
  }, [styles]);

  return { styles, setStyles };
}
