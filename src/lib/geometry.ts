import type {
  Annotation,
  NotePage,
  Point,
  ShapeAnnotation,
  StrokeAnnotation,
} from '../types';
import { createId } from './model';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lengthSquared;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function constrainPoint(
  start: { x: number; y: number },
  end: { x: number; y: number },
  shift: boolean,
  tool: 'line' | 'arrow' | 'rect' | 'ellipse',
): { x: number; y: number } {
  if (!shift) return end;
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  if (tool === 'line' || tool === 'arrow') {
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const length = Math.hypot(dx, dy);
    return {
      x: start.x + Math.cos(angle) * length,
      y: start.y + Math.sin(angle) * length,
    };
  }

  const size = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + Math.sign(dx || 1) * size,
    y: start.y + Math.sign(dy || 1) * size,
  };
}

export function isPointNearShape(
  annotation: ShapeAnnotation,
  x: number,
  y: number,
  radius: number,
): boolean {
  const threshold = radius + annotation.width / 2 + 3;
  const { start, end } = annotation;
  const left = Math.min(start.x, end.x);
  const right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const bottom = Math.max(start.y, end.y);

  if (annotation.tool === 'line' || annotation.tool === 'arrow') {
    return distanceToSegment(x, y, start.x, start.y, end.x, end.y) <= threshold;
  }

  const hasFill = Boolean(annotation.fill && annotation.fill.style !== 'none');

  if (annotation.tool === 'rect') {
    if (hasFill && x >= left && x <= right && y >= top && y <= bottom) return true;
    const edges: Array<[number, number, number, number]> = [
      [left, top, right, top],
      [right, top, right, bottom],
      [right, bottom, left, bottom],
      [left, bottom, left, top],
    ];
    return edges.some(([ax, ay, bx, by]) => distanceToSegment(x, y, ax, ay, bx, by) <= threshold);
  }

  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const rx = Math.max((right - left) / 2, 0.5);
  const ry = Math.max((bottom - top) / 2, 0.5);
  const normalized = Math.hypot((x - cx) / rx, (y - cy) / ry);
  if (hasFill && normalized <= 1) return true;
  const borderDistance = Math.abs(normalized - 1) * Math.min(rx, ry);
  return borderDistance <= threshold;
}

export function eraseAt(
  page: NotePage,
  layerIds: Set<string>,
  x: number,
  y: number,
  radius: number,
): { page: NotePage; removed: boolean } {
  let removed = false;
  const result: Annotation[] = [];

  for (const annotation of page.annotations) {
    if (!layerIds.has(annotation.layerId)) {
      result.push(annotation);
      continue;
    }

    if (annotation.kind === 'stroke') {
      const threshold = radius + annotation.width * 0.5;
      const points = annotation.points;
      let hit = false;
      for (const point of points) {
        if (Math.hypot(point.x - x, point.y - y) <= threshold) {
          hit = true;
          break;
        }
      }
      if (!hit) {
        result.push(annotation);
        continue;
      }

      removed = true;
      const runs: Point[][] = [];
      let run: Point[] = [];
      for (const point of points) {
        if (Math.hypot(point.x - x, point.y - y) <= threshold) {
          if (run.length > 0) runs.push(run);
          run = [];
        } else {
          run.push(point);
        }
      }
      if (run.length > 0) runs.push(run);
      for (const runPoints of runs) {
        if (runPoints.length === 0) continue;
        result.push({
          ...annotation,
          id: createId('erase'),
          points: runPoints,
        });
      }
      continue;
    }

    if (annotation.kind === 'shape') {
      if (isPointNearShape(annotation, x, y, radius)) {
        removed = true;
      } else {
        result.push(annotation);
      }
      continue;
    }

    const lineCount = Math.max(1, annotation.text.split('\n').length);
    const longest = Math.max(1, ...annotation.text.split('\n').map((line) => line.length));
    const width = longest * annotation.fontSize * 0.62;
    const height = lineCount * annotation.fontSize * 1.35;
    if (
      x >= annotation.x - radius &&
      x <= annotation.x + width + radius &&
      y >= annotation.y - radius &&
      y <= annotation.y + height + radius
    ) {
      removed = true;
    } else {
      result.push(annotation);
    }
  }

  return {
    page: removed ? { ...page, annotations: result } : page,
    removed,
  };
}

export function pointInShape(
  annotation: ShapeAnnotation,
  point: { x: number; y: number },
  tolerance = 6,
): boolean {
  return isPointNearShape(annotation, point.x, point.y, tolerance);
}

export function cloneStrokeAsDraft(
  base: Omit<StrokeAnnotation, 'id' | 'kind' | 'createdAt' | 'points'>,
  points: Point[],
): StrokeAnnotation {
  return {
    ...base,
    id: createId('draft'),
    kind: 'stroke',
    createdAt: Date.now(),
    points,
  };
}
