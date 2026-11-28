import { FONT_FAMILY } from '../constants';
import type {
  Annotation,
  Layer,
  NotePage,
  ShapeAnnotation,
  StrokeAnnotation,
  TextAnnotation,
} from '../types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SelectionHandle =
  | 'nw'
  | 'ne'
  | 'se'
  | 'sw'
  | 'start'
  | 'end';

let measureCanvas: HTMLCanvasElement | null = null;

function measureContext(): CanvasRenderingContext2D {
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  return measureCanvas.getContext('2d')!;
}

export function textAnnotationBounds(annotation: TextAnnotation): Rect {
  const ctx = measureContext();
  ctx.font = `500 ${annotation.fontSize}px ${FONT_FAMILY}`;
  const lines = annotation.text.split('\n');
  let width = annotation.fontSize;
  for (const line of lines) {
    width = Math.max(width, ctx.measureText(line || ' ').width);
  }
  return {
    x: annotation.x,
    y: annotation.y,
    w: width,
    h: lines.length * annotation.fontSize * 1.35,
  };
}

export function annotationBounds(annotation: Annotation): Rect {
  if (annotation.kind === 'text') return textAnnotationBounds(annotation);
  if (annotation.kind === 'shape') {
    return {
      x: Math.min(annotation.start.x, annotation.end.x),
      y: Math.min(annotation.start.y, annotation.end.y),
      w: Math.max(1, Math.abs(annotation.end.x - annotation.start.x)),
      h: Math.max(1, Math.abs(annotation.end.y - annotation.start.y)),
    };
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of annotation.points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 1, h: 1 };
  // Include the visual stroke thickness so the selection frame hugs the ink.
  const padding = Math.max(0, annotation.width / 2);
  return {
    x: minX - padding,
    y: minY - padding,
    w: Math.max(1, maxX - minX) + padding * 2,
    h: Math.max(1, maxY - minY) + padding * 2,
  };
}

export function pointInRect(point: { x: number; y: number }, rect: Rect, padding = 0): boolean {
  return (
    point.x >= rect.x - padding &&
    point.x <= rect.x + rect.w + padding &&
    point.y >= rect.y - padding &&
    point.y <= rect.y + rect.h + padding
  );
}

function distanceToSegment(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  let t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function shapeHit(annotation: ShapeAnnotation, point: { x: number; y: number }, tolerance: number): boolean {
  if (annotation.tool === 'line' || annotation.tool === 'arrow') {
    return (
      distanceToSegment(point, annotation.start, annotation.end) <=
      tolerance + annotation.width / 2
    );
  }
  return pointInRect(point, annotationBounds(annotation), tolerance);
}

function strokeHit(
  annotation: StrokeAnnotation,
  point: { x: number; y: number },
  tolerance: number,
): boolean {
  const points = annotation.points;
  if (points.length === 0) return false;
  const threshold = tolerance + annotation.width / 2;
  if (points.length === 1) {
    return Math.hypot(point.x - points[0].x, point.y - points[0].y) <= threshold;
  }
  for (let index = 1; index < points.length; index += 1) {
    if (distanceToSegment(point, points[index - 1], points[index]) <= threshold) {
      return true;
    }
  }
  return false;
}

export function orderedVisibleAnnotations(page: NotePage, layers: Layer[]): Annotation[] {
  const layerMap = new Map(layers.map((layer, index) => [layer.id, { layer, index }]));
  return page.annotations
    .map((annotation, index) => ({ annotation, index }))
    .filter(({ annotation }) => {
      const entry = layerMap.get(annotation.layerId);
      return Boolean(entry?.layer.visible && !entry.layer.locked);
    })
    .sort((a, b) => {
      const layerA = layerMap.get(a.annotation.layerId)?.index ?? 0;
      const layerB = layerMap.get(b.annotation.layerId)?.index ?? 0;
      return layerA === layerB ? a.index - b.index : layerA - layerB;
    })
    .map(({ annotation }) => annotation);
}

export function findSelectableAnnotation(
  page: NotePage,
  layers: Layer[],
  point: { x: number; y: number },
  tolerance: number,
): Annotation | null {
  const ordered = orderedVisibleAnnotations(page, layers);
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const annotation = ordered[index];
    if (annotation.kind === 'stroke') {
      if (strokeHit(annotation, point, tolerance)) return annotation;
      continue;
    }
    if (annotation.kind === 'text') {
      if (pointInRect(point, textAnnotationBounds(annotation), tolerance)) return annotation;
      continue;
    }
    if (shapeHit(annotation, point, tolerance)) return annotation;
  }
  return null;
}

export function findTextAnnotation(
  page: NotePage,
  layers: Layer[],
  point: { x: number; y: number },
  tolerance: number,
): TextAnnotation | null {
  const ordered = orderedVisibleAnnotations(page, layers);
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const annotation = ordered[index];
    if (annotation.kind !== 'text') continue;
    if (pointInRect(point, textAnnotationBounds(annotation), tolerance)) return annotation;
  }
  return null;
}

export function handlePoints(
  annotation: Annotation,
  bounds: Rect,
): Array<{ handle: SelectionHandle; x: number; y: number }> {
  if (annotation.kind === 'shape' && (annotation.tool === 'line' || annotation.tool === 'arrow')) {
    return [
      { handle: 'start', x: annotation.start.x, y: annotation.start.y },
      { handle: 'end', x: annotation.end.x, y: annotation.end.y },
    ];
  }
  return [
    { handle: 'nw', x: bounds.x, y: bounds.y },
    { handle: 'ne', x: bounds.x + bounds.w, y: bounds.y },
    { handle: 'se', x: bounds.x + bounds.w, y: bounds.y + bounds.h },
    { handle: 'sw', x: bounds.x, y: bounds.y + bounds.h },
  ];
}

export function hitHandle(
  annotation: Annotation,
  bounds: Rect,
  point: { x: number; y: number },
  zoom: number,
): SelectionHandle | null {
  const threshold = 9 / zoom;
  let best: { handle: SelectionHandle; distance: number } | null = null;
  for (const handle of handlePoints(annotation, bounds)) {
    const distance = Math.hypot(point.x - handle.x, point.y - handle.y);
    if (distance <= threshold && (!best || distance < best.distance)) {
      best = { handle: handle.handle, distance };
    }
  }
  return best?.handle ?? null;
}

function clampPoint(
  point: { x: number; y: number },
  width: number,
  height: number,
): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(width, point.x)),
    y: Math.max(0, Math.min(height, point.y)),
  };
}

export function moveAnnotation(
  annotation: Annotation,
  dx: number,
  dy: number,
  pageWidth: number,
  pageHeight: number,
): Annotation {
  const bounds = annotationBounds(annotation);
  const clampedX = Math.max(-bounds.x, Math.min(pageWidth - bounds.x - bounds.w, dx));
  const clampedY = Math.max(-bounds.y, Math.min(pageHeight - bounds.y - bounds.h, dy));
  if (annotation.kind === 'text') {
    return { ...annotation, x: annotation.x + clampedX, y: annotation.y + clampedY };
  }
  if (annotation.kind === 'shape') {
    return {
      ...annotation,
      start: { x: annotation.start.x + clampedX, y: annotation.start.y + clampedY },
      end: { x: annotation.end.x + clampedX, y: annotation.end.y + clampedY },
    };
  }
  return {
    ...annotation,
    points: annotation.points.map((point) => ({
      ...point,
      x: point.x + clampedX,
      y: point.y + clampedY,
    })),
  };
}

export function resizeAnnotation(
  annotation: Annotation,
  handle: SelectionHandle,
  point: { x: number; y: number },
  pageWidth: number,
  pageHeight: number,
): Annotation {
  const target = clampPoint(point, pageWidth, pageHeight);
  if (annotation.kind === 'shape') {
    if (annotation.tool === 'line' || annotation.tool === 'arrow') {
      if (handle === 'start') return { ...annotation, start: target };
      if (handle === 'end') return { ...annotation, end: target };
      return annotation;
    }
    const bounds = annotationBounds(annotation);
    let opposite = { x: bounds.x, y: bounds.y };
    if (handle === 'nw') opposite = { x: bounds.x + bounds.w, y: bounds.y + bounds.h };
    if (handle === 'ne') opposite = { x: bounds.x, y: bounds.y + bounds.h };
    if (handle === 'se') opposite = { x: bounds.x, y: bounds.y };
    if (handle === 'sw') opposite = { x: bounds.x + bounds.w, y: bounds.y };
    return {
      ...annotation,
      start: opposite,
      end: target,
    };
  }
  if (annotation.kind === 'text') {
    const bounds = textAnnotationBounds(annotation);
    let opposite = { x: bounds.x, y: bounds.y };
    let anchor = { x: bounds.x + bounds.w, y: bounds.y + bounds.h };
    if (handle === 'nw') {
      opposite = { x: bounds.x + bounds.w, y: bounds.y + bounds.h };
      anchor = { x: bounds.x, y: bounds.y };
    } else if (handle === 'ne') {
      opposite = { x: bounds.x, y: bounds.y + bounds.h };
      anchor = { x: bounds.x + bounds.w, y: bounds.y };
    } else if (handle === 'se') {
      opposite = { x: bounds.x, y: bounds.y };
      anchor = { x: bounds.x + bounds.w, y: bounds.y + bounds.h };
    } else if (handle === 'sw') {
      opposite = { x: bounds.x + bounds.w, y: bounds.y };
      anchor = { x: bounds.x, y: bounds.y + bounds.h };
    }
    const originalDiagonal = Math.max(1, Math.hypot(anchor.x - opposite.x, anchor.y - opposite.y));
    const nextDiagonal = Math.hypot(target.x - opposite.x, target.y - opposite.y);
    const scale = Math.max(0.35, Math.min(6, nextDiagonal / originalDiagonal));
    const width = bounds.w * scale;
    const height = bounds.h * scale;
    const x = handle === 'nw' || handle === 'sw' ? opposite.x - width : opposite.x;
    const y = handle === 'nw' || handle === 'ne' ? opposite.y - height : opposite.y;
    return {
      ...annotation,
      x: Math.max(0, Math.min(pageWidth - width, x)),
      y: Math.max(0, Math.min(pageHeight - height, y)),
      fontSize: annotation.fontSize * scale,
      width: annotation.width * scale,
    };
  }
  if (annotation.kind === 'stroke') {
    const bounds = annotationBounds(annotation);
    let anchor = { x: bounds.x, y: bounds.y };
    if (handle === 'nw') anchor = { x: bounds.x + bounds.w, y: bounds.y + bounds.h };
    else if (handle === 'ne') anchor = { x: bounds.x, y: bounds.y + bounds.h };
    else if (handle === 'se') anchor = { x: bounds.x, y: bounds.y };
    else if (handle === 'sw') anchor = { x: bounds.x + bounds.w, y: bounds.y };

    const safeWidth = Math.max(0.001, bounds.w);
    const safeHeight = Math.max(0.001, bounds.h);
    let scaleX = (target.x - anchor.x) / safeWidth;
    let scaleY = (target.y - anchor.y) / safeHeight;
    if (handle === 'nw' || handle === 'sw') scaleX = -scaleX;
    if (handle === 'nw' || handle === 'ne') scaleY = -scaleY;
    // Avoid collapsing the handwriting to a point or mirroring it wildly.
    scaleX = Math.max(0.02, Math.min(50, scaleX));
    scaleY = Math.max(0.02, Math.min(50, scaleY));
    const widthScale = Math.sqrt(scaleX * scaleY);
    return {
      ...annotation,
      width: Math.max(0.2, Math.min(80, annotation.width * widthScale)),
      points: annotation.points.map((point) => ({
        ...point,
        x: anchor.x + (point.x - anchor.x) * scaleX,
        y: anchor.y + (point.y - anchor.y) * scaleY,
      })),
    };
  }
  return annotation;
}

export function drawSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  annotation: Annotation,
  zoom: number,
): void {
  const bounds = annotationBounds(annotation);
  const accent = '#c94f3d';
  const handleRadius = 4.5 / zoom;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 1.2 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);
  ctx.strokeRect(bounds.x - 2 / zoom, bounds.y - 2 / zoom, bounds.w + 4 / zoom, bounds.h + 4 / zoom);
  ctx.setLineDash([]);
  for (const handle of handlePoints(annotation, bounds)) {
    ctx.beginPath();
    ctx.arc(handle.x, handle.y, handleRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
