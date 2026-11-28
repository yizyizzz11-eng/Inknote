import type { CSSProperties } from 'react';
import type { NoteBackground, PaperPattern } from '../types';

type Ctx = CanvasRenderingContext2D;

function parseColor(color: string): { r: number; g: number; b: number } {
  const hex = color.replace('#', '');
  if (hex.length === 3) {
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16),
    };
  }
  if (hex.length >= 6) {
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
    };
  }
  return { r: 255, g: 255, b: 255 };
}

export function paperLineColor(background: string): string {
  const { r, g, b } = parseColor(background);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.44 ? 'rgba(255, 255, 255, 0.19)' : 'rgba(27, 36, 48, 0.12)';
}

export function paperLineStrongColor(background: string): string {
  const { r, g, b } = parseColor(background);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.44 ? 'rgba(255, 255, 255, 0.3)' : 'rgba(27, 36, 48, 0.19)';
}

export function paperCss(background: NoteBackground, zoom: number): CSSProperties {
  const line = paperLineColor(background.color);
  const style: CSSProperties = {
    backgroundColor: background.color,
    backgroundRepeat: 'repeat',
  };
  const pattern: PaperPattern = background.pattern;
  if (pattern === 'lined') {
    const gap = Math.max(8, 28 * zoom);
    style.backgroundImage = `repeating-linear-gradient(to bottom, transparent 0, transparent ${gap - 1}px, ${line} ${gap - 1}px, ${line} ${gap}px)`;
    style.backgroundSize = `100% ${gap}px`;
  } else if (pattern === 'grid') {
    const gap = Math.max(8, 24 * zoom);
    style.backgroundImage = `repeating-linear-gradient(to bottom, transparent 0, transparent ${gap - 1}px, ${line} ${gap - 1}px, ${line} ${gap}px), repeating-linear-gradient(to right, transparent 0, transparent ${gap - 1}px, ${line} ${gap - 1}px, ${line} ${gap}px)`;
    style.backgroundSize = `${gap}px ${gap}px`;
  } else if (pattern === 'dots') {
    const gap = Math.max(8, 22 * zoom);
    style.backgroundImage = `radial-gradient(circle, ${paperLineStrongColor(background.color)} 0.85px, transparent 1.1px)`;
    style.backgroundSize = `${gap}px ${gap}px`;
  }
  return style;
}

export function drawPaperBackground(
  ctx: Ctx,
  width: number,
  height: number,
  background: NoteBackground,
): void {
  ctx.save();
  ctx.fillStyle = background.color;
  ctx.fillRect(0, 0, width, height);
  const line = paperLineColor(background.color);
  const strong = paperLineStrongColor(background.color);
  ctx.strokeStyle = line;
  ctx.fillStyle = strong;
  ctx.lineWidth = 0.65;

  if (background.pattern === 'lined') {
    const gap = 28;
    for (let y = gap; y < height; y += gap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (background.pattern === 'grid') {
    const gap = 24;
    for (let y = gap; y < height; y += gap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    for (let x = gap; x < width; x += gap) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  } else if (background.pattern === 'dots') {
    const gap = 22;
    for (let y = gap; y < height; y += gap) {
      for (let x = gap; x < width; x += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
