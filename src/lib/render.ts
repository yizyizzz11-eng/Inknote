import { FONT_FAMILY } from '../constants';
import type {
  Annotation,
  Layer,
  NotePage,
  Point,
  ShapeAnnotation,
  StrokeAnnotation,
} from '../types';
import { drawSelectionOverlay } from './selection';

type Ctx = CanvasRenderingContext2D;

function pressureWidth(annotation: StrokeAnnotation, point: Point): number {
  const pressure = Math.min(1, Math.max(0, point.p ?? 1));
  if (annotation.tool === 'highlighter') {
    return Math.max(1, annotation.width * (0.72 + 0.28 * pressure));
  }
  if (annotation.tool === 'pencil') {
    return Math.max(0.35, annotation.width * (0.28 + 0.72 * pressure));
  }
  return Math.max(0.35, annotation.width * (0.22 + 0.78 * pressure));
}

function strokeNormals(points: Point[]): Array<{ x: number; y: number }> {
  return points.map((point, index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    let dx = next.x - previous.x;
    let dy = next.y - previous.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.0001) {
      dx = 1;
      dy = 0;
    } else {
      dx /= length;
      dy /= length;
    }
    return { x: -dy, y: dx };
  });
}

function drawRibbon(ctx: Ctx, annotation: StrokeAnnotation): void {
  const points = annotation.points;
  if (points.length === 0) return;

  if (points.length === 1) {
    const point = points[0];
    const radius = pressureWidth(annotation, point) / 2;
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(radius, 0.25), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const normals = strokeNormals(points);
  const radii = points.map((point) => Math.max(0.2, pressureWidth(annotation, point) / 2));
  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];

  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const normal = normals[index];
    const radius = radii[index];
    left.push({ x: point.x + normal.x * radius, y: point.y + normal.y * radius });
    right.push({ x: point.x - normal.x * radius, y: point.y - normal.y * radius });
  }

  const startAngle = Math.atan2(normals[0].y, normals[0].x);
  const endAngle = Math.atan2(
    normals[normals.length - 1].y,
    normals[normals.length - 1].x,
  );
  const endPoint = points[points.length - 1];
  const startPoint = points[0];

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);

  for (let index = 1; index < left.length; index += 1) {
    ctx.lineTo(left[index].x, left[index].y);
  }

  const endSteps = 7;
  for (let step = 1; step <= endSteps; step += 1) {
    const angle = endAngle - (Math.PI * step) / endSteps;
    ctx.lineTo(
      endPoint.x + Math.cos(angle) * radii[radii.length - 1],
      endPoint.y + Math.sin(angle) * radii[radii.length - 1],
    );
  }

  for (let index = right.length - 1; index >= 0; index -= 1) {
    ctx.lineTo(right[index].x, right[index].y);
  }

  const startSteps = 7;
  for (let step = 1; step <= startSteps; step += 1) {
    // Traverse the start cap through the back of the stroke (left side for a
    // rightward tangent). Adding to the angle here would cross the right side
    // and cut a crescent-shaped notch into every stroke start.
    const angle = startAngle + Math.PI - (Math.PI * step) / startSteps;
    ctx.lineTo(
      startPoint.x + Math.cos(angle) * radii[0],
      startPoint.y + Math.sin(angle) * radii[0],
    );
  }

  ctx.closePath();
  ctx.fill();
}

function drawArrowHead(
  ctx: Ctx,
  start: { x: number; y: number },
  end: { x: number; y: number },
  width: number,
  color: string,
): void {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const size = Math.max(10, width * 4.2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(end.x - size * Math.cos(angle - Math.PI / 7), end.y - size * Math.sin(angle - Math.PI / 7));
  ctx.lineTo(end.x, end.y);
  ctx.lineTo(end.x - size * Math.cos(angle + Math.PI / 7), end.y - size * Math.sin(angle + Math.PI / 7));
  ctx.stroke();
}

function traceShapePath(ctx: Ctx, annotation: ShapeAnnotation): void {
  const { start, end } = annotation;
  if (annotation.tool === 'rect') {
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    ctx.rect(x, y, width, height);
    return;
  }
  const cx = (start.x + end.x) / 2;
  const cy = (start.y + end.y) / 2;
  const rx = Math.abs(end.x - start.x) / 2;
  const ry = Math.abs(end.y - start.y) / 2;
  ctx.ellipse(cx, cy, Math.max(rx, 0.2), Math.max(ry, 0.2), 0, 0, Math.PI * 2);
}

function drawShapeFill(
  ctx: Ctx,
  annotation: ShapeAnnotation,
  baseAlpha: number,
): void {
  const fill = annotation.fill;
  if (!fill || fill.style === 'none') return;
  const { start, end } = annotation;
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  if (width < 0.1 || height < 0.1) return;

  ctx.save();
  ctx.beginPath();
  traceShapePath(ctx, annotation);
  if (fill.style === 'solid' || fill.style === 'soft') {
    ctx.globalAlpha = baseAlpha * (fill.style === 'soft' ? 0.28 : 1);
    ctx.fillStyle = fill.color;
    ctx.fill();
  } else {
    // Hatch: clip to the shape, then lay down evenly spaced diagonal lines.
    ctx.clip();
    ctx.globalAlpha = baseAlpha * 0.6;
    ctx.strokeStyle = fill.color;
    ctx.lineWidth = Math.max(0.7, Math.min(2.4, annotation.width * 0.55));
    const spacing = Math.max(5, annotation.width * 2.4);
    for (let offset = -height; offset <= width; offset += spacing) {
      ctx.beginPath();
      ctx.moveTo(left + offset, top);
      ctx.lineTo(left + offset + height, top + height);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawAnnotation(ctx: Ctx, annotation: Annotation, layerOpacity = 1): void {
  const baseAlpha = Math.max(0, Math.min(1, annotation.opacity * layerOpacity));
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.fillStyle = annotation.color;
  ctx.strokeStyle = annotation.color;

  if (annotation.kind === 'stroke') {
    drawRibbon(ctx, annotation);
  } else if (annotation.kind === 'shape') {
    const { start, end } = annotation;
    ctx.lineWidth = Math.max(0.4, annotation.width);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (annotation.tool === 'line' || annotation.tool === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      if (annotation.tool === 'arrow') {
        drawArrowHead(ctx, start, end, annotation.width, annotation.color);
      }
    } else {
      drawShapeFill(ctx, annotation, baseAlpha);
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = annotation.color;
      ctx.strokeStyle = annotation.color;
      ctx.beginPath();
      traceShapePath(ctx, annotation);
      ctx.stroke();
    }
  } else {
    const lines = annotation.text.split('\n');
    const lineHeight = annotation.fontSize * 1.35;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `500 ${annotation.fontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = annotation.color;
    lines.forEach((line, index) => {
      ctx.fillText(line, annotation.x, annotation.y + index * lineHeight);
    });
  }

  ctx.restore();
}

export function renderPageAnnotations(
  canvas: HTMLCanvasElement,
  page: NotePage,
  layers: Layer[],
  scale: number,
  options: { includeHidden?: boolean } = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const layerOrder = new Map(layers.map((layer, index) => [layer.id, { layer, index }]));
  const ordered = page.annotations
    .map((annotation, index) => ({ annotation, index }))
    .sort((a, b) => {
      const layerA = layerOrder.get(a.annotation.layerId)?.index ?? 0;
      const layerB = layerOrder.get(b.annotation.layerId)?.index ?? 0;
      return layerA === layerB ? a.index - b.index : layerA - layerB;
    });

  for (const { annotation } of ordered) {
    const entry = layerOrder.get(annotation.layerId);
    if (!entry) continue;
    if (!entry.layer.visible && !options.includeHidden) continue;
    drawAnnotation(ctx, annotation, entry.layer.opacity);
  }
}

export function clearCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function renderDraft(
  canvas: HTMLCanvasElement,
  annotation: Annotation | null,
  scale: number,
  selection: Annotation | null = null,
  zoom = 1,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!annotation && !selection) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (annotation) drawAnnotation(ctx, annotation, 1);
  if (selection) drawSelectionOverlay(ctx, selection, zoom);
}

export function canvasSizeFor(
  width: number,
  height: number,
  zoom: number,
  dpr: number,
  maxDimension = 5200,
): { width: number; height: number; scale: number } {
  const scale = Math.min(zoom * dpr, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

export function drawEraserCursor(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  radius: number,
  zoom: number,
  dpr: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = zoom * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const screenX = x * zoom;
  const screenY = y * zoom;
  const screenRadius = radius * zoom;
  ctx.beginPath();
  ctx.arc(screenX, screenY, screenRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.36)';
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(17,24,39,0.55)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(screenX, screenY, Math.max(1, screenRadius * 0.12), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(17,24,39,0.45)';
  ctx.fill();
  void scale;
}

export function strokePathForPreview(points: Point[]): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}

export const CANVAS_FONT = FONT_FAMILY;
