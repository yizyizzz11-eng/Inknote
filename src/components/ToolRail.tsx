import {
  ArrowUpRight,
  Circle,
  Eraser,
  Hand,
  Highlighter,
  Laser,
  Minus,
  MousePointer2,
  PenLine,
  Pencil,
  Square,
  Type,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { TOOL_META } from '../constants';
import type { ToolId } from '../types';

const ICONS: Record<ToolId, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  select: MousePointer2,
  pan: Hand,
  pen: PenLine,
  pencil: Pencil,
  highlighter: Highlighter,
  eraser: Eraser,
  line: Minus,
  arrow: ArrowUpRight,
  rect: Square,
  ellipse: Circle,
  text: Type,
  laser: Laser,
};

interface ToolRailProps {
  tool: ToolId;
  shortcuts: Record<string, string>;
  onSelect: (tool: ToolId) => void;
}

const GROUPS: ToolId[][] = [
  ['select', 'pan'],
  ['pen', 'pencil', 'highlighter', 'eraser'],
  ['line', 'arrow', 'rect', 'ellipse'],
  ['text', 'laser'],
];

export default function ToolRail({ tool, shortcuts, onSelect }: ToolRailProps) {
  return (
    <aside className="tool-rail" aria-label="绘图工具">
      {GROUPS.map((group, index) => (
        <div className="tool-group" key={group.join('-')}>
          {index > 0 && <div className="tool-divider" />}
          {group.map((id) => {
            const Icon = ICONS[id];
            const meta = TOOL_META[id];
            const key = shortcuts[id];
            return (
              <button
                key={id}
                type="button"
                className={`tool-button ${tool === id ? 'active' : ''}`}
                onClick={() => onSelect(id)}
                title={`${meta.label}  ${key ? `[${key.toUpperCase()}]` : ''}\n${meta.hint}`}
                aria-label={`${meta.label}：${meta.hint}`}
                aria-pressed={tool === id}
              >
                <Icon size={21} strokeWidth={1.85} />
              </button>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
