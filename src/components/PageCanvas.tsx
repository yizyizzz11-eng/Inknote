import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FONT_FAMILY } from '../constants';
import { clamp } from '../lib/geometry';
import { createId } from '../lib/model';
import type { PDFDocumentProxy } from '../lib/pdf';
import { renderPdfPageToCanvas } from '../lib/pdf';
import { paperCss } from '../lib/paper';
import {
  canvasSizeFor,
  clearCanvas,
  renderDraft,
  renderPageAnnotations,
} from '../lib/render';
import {
  annotationBounds,
  findSelectableAnnotation,
  findTextAnnotation,
  handlePoints,
  hitHandle,
  moveAnnotation,
  pointInRect,
  resizeAnnotation,
  type Rect,
  type SelectionHandle,
} from '../lib/selection';
import { isEditableTarget } from '../lib/shortcuts';
import type {
  Annotation,
  AppSettings,
  Layer,
  NoteDoc,
  NotePage,
  Point,
  ShapeAnnotation,
  StrokeAnnotation,
  TextAnnotation,
  ToolId,
  ToolStyles,
} from '../types';

type Interaction =
  | {
      mode: 'draw';
      pointerId: number;
      annotation: StrokeAnnotation;
      last: Point;
      pressure: number;
    }
  | {
      mode: 'shape';
      pointerId: number;
      annotation: ShapeAnnotation;
      start: { x: number; y: number };
    }
  | {
      mode: 'erase';
      pointerId: number;
      last: { x: number; y: number };
      radius: number;
    }
  | {
      mode: 'pan';
      pointerId: number;
      clientX: number;
      clientY: number;
      scrollLeft: number;
      scrollTop: number;
    }
  | {
      mode: 'laser';
      pointerId: number;
      last: { x: number; y: number };
    }
  | {
      mode: 'select';
      pointerId: number;
      kind: 'move' | 'resize';
      annotationId: string;
      handle: SelectionHandle | null;
      start: { x: number; y: number };
      original: Annotation;
      preview: Annotation;
      bounds: Rect;
      moved: boolean;
    };

interface TextEditorState {
  x: number;
  y: number;
  value: string;
  annotationId?: string;
  fontSize: number;
  color: string;
}

interface PageCanvasProps {
  doc: NoteDoc;
  page: NotePage;
  pageNumber: number;
  pdf: PDFDocumentProxy | null;
  zoom: number;
  dpr: number;
  active: boolean;
  activeLayer: Layer | undefined;
  tool: ToolId;
  styles: ToolStyles;
  settings: AppSettings;
  viewportRef: MutableRefObject<HTMLDivElement | null>;
  onActivatePage: () => void;
  onAddAnnotation: (pageId: string, annotation: Annotation) => void;
  onUpdateAnnotation: (pageId: string, annotation: Annotation) => void;
  onDeleteAnnotation: (pageId: string, annotationId: string) => void;
  onEraseStart: (pageId: string) => void;
  onErasePath: (
    pageId: string,
    points: Array<{ x: number; y: number }>,
    radius: number,
  ) => void;
  onEraseEnd: () => void;
  onNotice: (message: string) => void;
  onPointerTypeChange: (type: string) => void;
}

interface TextEditorProps {
  editor: TextEditorState;
  zoom: number;
  pageWidth: number;
  pageHeight: number;
  onChange: (value: string) => void;
  onCommit: () => void;
  onCancel: () => void;
}

function TextEditor({
  editor,
  zoom,
  pageWidth,
  pageHeight,
  onChange,
  onCommit,
  onCancel,
}: TextEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [editor.value, editor.fontSize, zoom]);

  const left = Math.min(editor.x * zoom, Math.max(0, pageWidth * zoom - 180));
  const top = Math.min(editor.y * zoom, Math.max(0, pageHeight * zoom - 50));
  const width = Math.max(150, Math.min(pageWidth * zoom - left - 6, 480));

  return (
    <textarea
      ref={ref}
      className="text-editor"
      value={editor.value}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onCommit}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          onCommit();
        }
      }}
      style={{
        left,
        top,
        width,
        color: editor.color,
        fontSize: editor.fontSize * zoom,
        lineHeight: 1.35,
        fontFamily: FONT_FAMILY,
      }}
      placeholder="输入文字…"
    />
  );
}

export default function PageCanvas({
  doc,
  page,
  pageNumber,
  pdf,
  zoom,
  dpr,
  active,
  activeLayer,
  tool,
  styles,
  settings,
  viewportRef,
  onActivatePage,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onEraseStart,
  onErasePath,
  onEraseEnd,
  onNotice,
  onPointerTypeChange,
}: PageCanvasProps) {
  const pageStageRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const draftCanvasRef = useRef<HTMLCanvasElement>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<Interaction | null>(null);
  const draftRef = useRef<Annotation | null>(null);
  const draftFrameRef = useRef(0);
  const [isPanning, setIsPanning] = useState(false);
  const [textEditor, setTextEditor] = useState<TextEditorState | null>(null);
  const textEditorRef = useRef<TextEditorState | null>(null);
  const textCommittedRef = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedAnnotationRef = useRef<Annotation | null>(null);
  const selectionPreviewRef = useRef<Annotation | null>(null);
  const pageCssWidth = page.width * zoom;
  const pageCssHeight = page.height * zoom;
  const canvasSize = canvasSizeFor(page.width, page.height, zoom, dpr);
  const renderScale = canvasSize.scale;
  const backgroundStyle = paperCss(doc.background, zoom);

  textEditorRef.current = textEditor;
  selectedAnnotationRef.current = selectedId
    ? page.annotations.find((annotation) => annotation.id === selectedId) || null
    : null;

  const stagePoint = useCallback(
    (clientX: number, clientY: number) => {
      const rect = pageStageRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: clamp((clientX - rect.left) / zoom, 0, page.width),
        y: clamp((clientY - rect.top) / zoom, 0, page.height),
      };
    },
    [page.height, page.width, zoom],
  );

  useLayoutEffect(() => {
    const ink = inkCanvasRef.current;
    if (!ink) return;
    if (ink.width !== canvasSize.width || ink.height !== canvasSize.height) {
      ink.width = canvasSize.width;
      ink.height = canvasSize.height;
    }
    renderPageAnnotations(ink, page, doc.layers, renderScale);
  }, [canvasSize.height, canvasSize.width, doc.layers, page, renderScale]);

  useLayoutEffect(() => {
    const draft = draftCanvasRef.current;
    if (!draft) return;
    if (draft.width !== canvasSize.width || draft.height !== canvasSize.height) {
      draft.width = canvasSize.width;
      draft.height = canvasSize.height;
    }
    const selected =
      selectionPreviewRef.current ||
      (selectedId
        ? page.annotations.find((annotation) => annotation.id === selectedId) || null
        : null);
    renderDraft(draft, draftRef.current, renderScale, selected, zoom);
  }, [canvasSize.height, canvasSize.width, page.annotations, renderScale, selectedId, zoom]);

  useEffect(() => {
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    if (!pdf || !page.pdfPageIndex) {
      canvas.width = 1;
      canvas.height = 1;
      clearCanvas(canvas);
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    renderPdfPageToCanvas(
      pdf,
      page.pdfPageIndex,
      canvas,
      renderScale,
      true,
      {
        get cancelled() {
          return cancelled;
        },
      },
      (renderTask) => {
        task = renderTask;
      },
    ).catch((error) => {
      if (!cancelled) console.error('PDF render failed', error);
    });
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // Render already completed.
      }
    };
  }, [page.pdfPageIndex, pdf, renderScale]);

  const renderScaleRef = useRef(renderScale);
  renderScaleRef.current = renderScale;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const requestDraftPaint = useCallback(() => {
    if (draftFrameRef.current) return;
    draftFrameRef.current = requestAnimationFrame(() => {
      draftFrameRef.current = 0;
      const canvas = draftCanvasRef.current;
      if (!canvas) return;
      renderDraft(
        canvas,
        draftRef.current,
        renderScaleRef.current,
        selectionPreviewRef.current || selectedAnnotationRef.current,
        zoomRef.current,
      );
    });
  }, []);

  useEffect(() => {
    requestDraftPaint();
  }, [requestDraftPaint, selectedId, page.annotations, zoom]);

  useEffect(() => {
    if (selectedId && !page.annotations.some((annotation) => annotation.id === selectedId)) {
      setSelectedId(null);
      selectionPreviewRef.current = null;
    }
  }, [page.annotations, selectedId]);

  useEffect(() => {
    if (!active || tool !== 'select') {
      setSelectedId(null);
      selectionPreviewRef.current = null;
      requestDraftPaint();
    }
    if (tool !== 'select' && pageStageRef.current) {
      pageStageRef.current.style.cursor = '';
    }
  }, [active, requestDraftPaint, tool]);

  useEffect(() => {
    if (!selectedId) return;
    const layer = doc.layers.find((item) =>
      page.annotations.some(
        (annotation) => annotation.id === selectedId && annotation.layerId === item.id,
      ),
    );
    if (layer && (!layer.visible || layer.locked)) {
      setSelectedId(null);
      selectionPreviewRef.current = null;
      requestDraftPaint();
    }
  }, [doc.layers, page.annotations, requestDraftPaint, selectedId]);

  const clearDraft = useCallback(() => {
    draftRef.current = null;
    if (draftFrameRef.current) {
      cancelAnimationFrame(draftFrameRef.current);
      draftFrameRef.current = 0;
    }
    const canvas = draftCanvasRef.current;
    if (canvas) {
      renderDraft(
        canvas,
        null,
        renderScaleRef.current,
        selectionPreviewRef.current || selectedAnnotationRef.current,
        zoomRef.current,
      );
    }
  }, []);

  const updateCursor = useCallback(
    (clientX: number, clientY: number, visible = true) => {
      const element = cursorRef.current;
      if (!element) return;
      if (
        !visible ||
        ['pan', 'text', 'select'].includes(tool) ||
        (tool !== 'eraser' &&
          !['pen', 'pencil', 'highlighter', 'laser'].includes(tool))
      ) {
        element.style.opacity = '0';
        return;
      }
      let diameter = 16;
      let background = 'rgba(17,24,39,0.05)';
      let border = 'rgba(17,24,39,0.6)';
      if (tool === 'eraser') {
        diameter = settings.eraserSize * 2 * zoom;
        background = 'rgba(255,255,255,0.4)';
        border = 'rgba(17,24,39,0.5)';
      } else if (tool === 'highlighter') {
        diameter = Math.max(10, styles.highlighter.width * zoom);
        background = `${styles.highlighter.color}33`;
        border = `${styles.highlighter.color}aa`;
      } else if (tool === 'pencil') {
        diameter = Math.max(7, styles.pencil.width * zoom + 4);
      } else if (tool === 'laser') {
        diameter = 10;
        background = 'rgba(255,46,86,0.15)';
        border = 'rgba(255,46,86,0.9)';
      } else {
        diameter = Math.max(7, styles.pen.width * zoom + 4);
      }
      element.style.width = `${diameter}px`;
      element.style.height = `${diameter}px`;
      element.style.background = background;
      element.style.borderColor = border;
      element.style.boxShadow =
        tool === 'laser'
          ? '0 0 14px rgba(255,46,86,0.9)'
          : '0 0 0 1px rgba(255,255,255,0.55)';
      element.style.opacity = '1';
      element.style.transform = `translate3d(${clientX}px, ${clientY}px, 0) translate(-50%, -50%)`;
    },
    [settings.eraserSize, styles, tool, zoom],
  );

  const hideCursor = useCallback(() => {
    if (cursorRef.current) cursorRef.current.style.opacity = '0';
  }, []);

  const updateSelectCursor = useCallback(
    (point: { x: number; y: number }) => {
      const stage = pageStageRef.current;
      if (!stage) return;
      if (tool !== 'select') return;
      const selected = selectedAnnotationRef.current;
      if (selected) {
        const bounds = annotationBounds(selected);
        const handle = hitHandle(selected, bounds, point, zoom);
        if (handle === 'nw' || handle === 'se') {
          stage.style.cursor = 'nwse-resize';
          return;
        }
        if (handle === 'ne' || handle === 'sw') {
          stage.style.cursor = 'nesw-resize';
          return;
        }
        if (handle === 'start' || handle === 'end') {
          stage.style.cursor = 'crosshair';
          return;
        }
        if (pointInRect(point, bounds, 6 / zoom)) {
          stage.style.cursor = 'move';
          return;
        }
      }
      const hit = findSelectableAnnotation(page, doc.layers, point, 7 / zoom);
      if (hit) {
        const bounds = annotationBounds(hit);
        const handle = hitHandle(hit, bounds, point, zoom);
        stage.style.cursor =
          handle === 'nw' || handle === 'se'
            ? 'nwse-resize'
            : handle === 'ne' || handle === 'sw'
              ? 'nesw-resize'
              : handle
                ? 'crosshair'
                : 'move';
        return;
      }
      stage.style.cursor = 'default';
    },
    [doc.layers, page, tool, zoom],
  );

  const commitText = useCallback(() => {
    if (textCommittedRef.current) return;
    const editor = textEditorRef.current;
    if (!editor) return;
    textCommittedRef.current = true;
    setTextEditor(null);
    const text = editor.value.replace(/[ \t]+$/gm, '');
    if (editor.annotationId) {
      const original = page.annotations.find(
        (annotation) => annotation.id === editor.annotationId,
      ) as TextAnnotation | undefined;
      if (!original) return;
      if (!text.trim()) {
        onDeleteAnnotation(page.id, original.id);
        return;
      }
      onUpdateAnnotation(page.id, { ...original, text });
      return;
    }
    if (!text.trim()) return;
    const style = styles.text;
    const annotation: TextAnnotation = {
      id: createId('text'),
      kind: 'text',
      tool: 'text',
      layerId: activeLayer?.id || doc.layers[doc.layers.length - 1]?.id || '',
      color: editor.color,
      width: editor.fontSize,
      opacity: style.opacity,
      fontSize: editor.fontSize,
      createdAt: Date.now(),
      x: editor.x,
      y: editor.y,
      text,
    };
    onAddAnnotation(page.id, annotation);
  }, [
    activeLayer,
    doc.layers,
    onAddAnnotation,
    onDeleteAnnotation,
    onUpdateAnnotation,
    page.annotations,
    page.id,
    styles.text,
  ]);

  const cancelText = useCallback(() => {
    textCommittedRef.current = true;
    setTextEditor(null);
  }, []);

  const openNewTextEditor = useCallback(
    (point: { x: number; y: number }) => {
      const editorWidth = Math.min(300 / zoom, page.width * 0.6);
      const editorHeight = Math.min(80 / zoom, page.height * 0.4);
      textCommittedRef.current = false;
      setTextEditor({
        x: Math.min(point.x, Math.max(0, page.width - editorWidth)),
        y: Math.min(point.y, Math.max(0, page.height - editorHeight)),
        value: '',
        fontSize: styles.text.width,
        color: styles.text.color,
      });
    },
    [page.height, page.width, styles.text, zoom],
  );

  const openExistingTextEditor = useCallback(
    (annotation: TextAnnotation) => {
      textCommittedRef.current = false;
      setTextEditor({
        x: annotation.x,
        y: annotation.y,
        value: annotation.text,
        annotationId: annotation.id,
        fontSize: annotation.fontSize,
        color: annotation.color,
      });
    },
    [],
  );

  const laserPointsRef = useRef<Array<{ x: number; y: number; time: number; stroke: number }>>([]);
  const laserStrokeRef = useRef(0);
  const laserFrameRef = useRef(0);
  const laserMetaRef = useRef({
    zoom,
    ratio: renderScale / zoom,
    duration: settings.laserDuration,
  });
  laserMetaRef.current = {
    zoom,
    ratio: renderScale / zoom,
    duration: settings.laserDuration,
  };

  const drawLaserFrame = useCallback((now: number) => {
    const canvas = laserCanvasRef.current;
    if (!canvas) {
      laserFrameRef.current = 0;
      return;
    }
    const meta = laserMetaRef.current;
    const duration = meta.duration;
    const alive = laserPointsRef.current.filter((point) => now - point.time < duration);
    laserPointsRef.current = alive;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (alive.length === 0) {
      laserFrameRef.current = 0;
      return;
    }
    ctx.setTransform(meta.ratio, 0, 0, meta.ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let index = 1; index < alive.length; index += 1) {
      const previous = alive[index - 1];
      const current = alive[index];
      // Never bridge two separate pointer-down strokes. Without this, starting
      // a new laser stroke draws a line back to the previous stroke's tail.
      if (current.stroke !== previous.stroke) continue;
      if (current.x === previous.x && current.y === previous.y) continue;
      const age = now - current.time;
      const alpha = Math.max(0, 1 - age / duration);
      if (alpha <= 0.01) continue;
      ctx.save();
      ctx.shadowColor = `rgba(255, 45, 86, ${alpha * 0.95})`;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = `rgba(255, 42, 80, ${alpha * 0.95})`;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(previous.x * meta.zoom, previous.y * meta.zoom);
      ctx.lineTo(current.x * meta.zoom, current.y * meta.zoom);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(255, 230, 236, ${alpha * 0.9})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    const last = alive[alive.length - 1];
    if (last) {
      const age = now - last.time;
      const alpha = Math.max(0.15, 1 - age / duration);
      const x = last.x * meta.zoom;
      const y = last.y * meta.zoom;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, 13);
      gradient.addColorStop(0, `rgba(255, 245, 248, ${alpha})`);
      gradient.addColorStop(0.15, `rgba(255, 95, 125, ${alpha * 0.95})`);
      gradient.addColorStop(0.45, `rgba(255, 32, 70, ${alpha * 0.4})`);
      gradient.addColorStop(1, 'rgba(255, 32, 70, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    laserFrameRef.current = requestAnimationFrame(drawLaserFrame);
  }, []);

  const ensureLaserLoop = useCallback(() => {
    if (!laserFrameRef.current) {
      laserFrameRef.current = requestAnimationFrame(drawLaserFrame);
    }
  }, [drawLaserFrame]);

  const clearLaser = useCallback(() => {
    laserPointsRef.current = [];
    if (laserFrameRef.current) {
      cancelAnimationFrame(laserFrameRef.current);
      laserFrameRef.current = 0;
    }
    const canvas = laserCanvasRef.current;
    if (canvas) clearCanvas(canvas);
  }, []);

  useEffect(() => {
    const canvas = laserCanvasRef.current;
    if (!canvas) return;
    canvas.width = canvasSize.width;
    canvas.height = canvasSize.height;
    clearLaser();
  }, [canvasSize.height, canvasSize.width, clearLaser, page.id]);

  useEffect(() => {
    if (tool !== 'laser') clearLaser();
  }, [clearLaser, tool]);

  useEffect(() => {
    return () => {
      if (laserFrameRef.current) cancelAnimationFrame(laserFrameRef.current);
      if (draftFrameRef.current) cancelAnimationFrame(draftFrameRef.current);
    };
  }, []);

  const rawPressure = (event: ReactPointerEvent | PointerEvent) => {
    if (event.pointerType !== 'pen' || !settings.pressureEnabled) return 1;
    const value = event.pressure > 0 ? event.pressure : 0.25;
    return Math.pow(clamp(value, 0.05, 1), 0.85);
  };

  const makePoint = (
    event: ReactPointerEvent | PointerEvent,
    last: Point | undefined,
    pressureState: number,
  ): { point: Point; pressure: number } => {
    const base = stagePoint(event.clientX, event.clientY);
    const raw = rawPressure(event);
    const pressure = last ? pressureState * 0.65 + raw * 0.35 : raw;
    const factor = 1 - settings.smoothing * 0.45;
    return {
      point: {
        x: last ? last.x + (base.x - last.x) * factor : base.x,
        y: last ? last.y + (base.y - last.y) * factor : base.y,
        p: pressure,
        t: performance.now(),
      },
      pressure,
    };
  };

  const appendStrokePoints = (
    interaction: Extract<Interaction, { mode: 'draw' }>,
    events: Array<ReactPointerEvent | PointerEvent>,
  ) => {
    let last = interaction.last;
    let pressure = interaction.pressure;
    let changed = false;
    for (const event of events) {
      const next = makePoint(event, last, pressure);
      if (Math.hypot(next.point.x - last.x, next.point.y - last.y) < 0.5 / zoom) {
        continue;
      }
      interaction.annotation.points.push(next.point);
      last = next.point;
      pressure = next.pressure;
      changed = true;
    }
    interaction.last = last;
    interaction.pressure = pressure;
    if (changed) requestDraftPaint();
  };

  const startSelection = (
    event: ReactPointerEvent<HTMLDivElement>,
    annotation: Annotation,
    kind: 'move' | 'resize',
    handle: SelectionHandle | null,
    point: { x: number; y: number },
  ) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(annotation.id);
    selectionPreviewRef.current = annotation;
    interactionRef.current = {
      mode: 'select',
      pointerId: event.pointerId,
      kind,
      annotationId: annotation.id,
      handle,
      start: point,
      original: annotation,
      preview: annotation,
      bounds: annotationBounds(annotation),
      moved: false,
    };
    requestDraftPaint();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (interactionRef.current) return;
    if ((event.target as HTMLElement).closest('.text-editor')) return;
    onActivatePage();
    onPointerTypeChange(event.pointerType);

    if (textEditorRef.current) {
      commitText();
      return;
    }

    const wantsPan = tool === 'pan' || event.button === 1;
    if (wantsPan) {
      event.preventDefault();
      const viewport = viewportRef.current;
      if (!viewport) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      interactionRef.current = {
        mode: 'pan',
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        scrollLeft: viewport.scrollLeft,
        scrollTop: viewport.scrollTop,
      };
      setIsPanning(true);
      if (pageStageRef.current) pageStageRef.current.style.cursor = 'grabbing';
      hideCursor();
      return;
    }

    if (event.button !== 0) return;
    const point = stagePoint(event.clientX, event.clientY);

    if (tool === 'select') {
      event.preventDefault();
      const selected = selectedAnnotationRef.current;
      if (selected) {
        const bounds = annotationBounds(selected);
        const handle = hitHandle(selected, bounds, point, zoom);
        if (handle) {
          startSelection(event, selected, 'resize', handle, point);
          return;
        }
        if (pointInRect(point, bounds, 6 / zoom)) {
          startSelection(event, selected, 'move', null, point);
          return;
        }
      }
      const hit = findSelectableAnnotation(page, doc.layers, point, 7 / zoom);
      if (hit) {
        startSelection(event, hit, 'move', null, point);
        return;
      }
      setSelectedId(null);
      selectionPreviewRef.current = null;
      requestDraftPaint();
      return;
    }

    if (activeLayer && (!activeLayer.visible || activeLayer.locked)) {
      onNotice(activeLayer.locked ? '当前图层已锁定，请先解锁' : '当前图层已隐藏，请先显示');
      return;
    }

    if (tool === 'text') {
      event.preventDefault();
      openNewTextEditor(point);
      return;
    }

    if (tool !== 'laser' && !activeLayer) {
      onNotice('请先选择一个图层');
      return;
    }
    if (tool === 'eraser' && !activeLayer) {
      onNotice('请先选择一个图层');
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();

    if (tool === 'eraser') {
      onEraseStart(page.id);
      const radius = settings.eraserSize;
      onErasePath(page.id, [point], radius);
      interactionRef.current = {
        mode: 'erase',
        pointerId: event.pointerId,
        last: point,
        radius,
      };
      updateCursor(event.clientX, event.clientY);
      return;
    }

    if (tool === 'laser') {
      laserStrokeRef.current += 1;
      laserPointsRef.current = [
        ...laserPointsRef.current,
        {
          x: point.x,
          y: point.y,
          time: performance.now(),
          stroke: laserStrokeRef.current,
        },
      ];
      interactionRef.current = { mode: 'laser', pointerId: event.pointerId, last: point };
      ensureLaserLoop();
      hideCursor();
      return;
    }

    if (!activeLayer) return;
    const style = styles[tool as Exclude<ToolId, 'select' | 'pan' | 'eraser' | 'laser'>];

    if (tool === 'pen' || tool === 'pencil' || tool === 'highlighter') {
      const pressure = rawPressure(event);
      const annotation: StrokeAnnotation = {
        id: createId('ink'),
        kind: 'stroke',
        tool,
        layerId: activeLayer.id,
        color: style.color,
        width: style.width,
        opacity: style.opacity,
        createdAt: Date.now(),
        points: [{ x: point.x, y: point.y, p: pressure, t: performance.now() }],
      };
      draftRef.current = annotation;
      requestDraftPaint();
      interactionRef.current = {
        mode: 'draw',
        pointerId: event.pointerId,
        annotation,
        last: annotation.points[0],
        pressure,
      };
      updateCursor(event.clientX, event.clientY);
      return;
    }

    if (tool === 'line' || tool === 'arrow' || tool === 'rect' || tool === 'ellipse') {
      const fill =
        (tool === 'rect' || tool === 'ellipse') &&
        style.fillStyle &&
        style.fillStyle !== 'none'
          ? { color: style.fillColor || style.color, style: style.fillStyle }
          : undefined;
      const annotation: ShapeAnnotation = {
        id: createId('shape'),
        kind: 'shape',
        tool,
        layerId: activeLayer.id,
        color: style.color,
        width: style.width,
        opacity: style.opacity,
        createdAt: Date.now(),
        start: point,
        end: point,
        ...(fill ? { fill } : {}),
      };
      draftRef.current = annotation;
      requestDraftPaint();
      interactionRef.current = {
        mode: 'shape',
        pointerId: event.pointerId,
        annotation,
        start: point,
      };
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const interaction = interactionRef.current;
    if (interaction?.mode === 'pan') {
      hideCursor();
      const viewport = viewportRef.current;
      if (!viewport) return;
      viewport.scrollLeft = interaction.scrollLeft - (event.clientX - interaction.clientX);
      viewport.scrollTop = interaction.scrollTop - (event.clientY - interaction.clientY);
      return;
    }

    if (tool === 'select' && !interaction) {
      updateSelectCursor(stagePoint(event.clientX, event.clientY));
      hideCursor();
      return;
    }

    if (interaction?.mode === 'laser') {
      hideCursor();
    } else if (tool !== 'select') {
      updateCursor(event.clientX, event.clientY, true);
    }
    if (!interaction) return;

    if (interaction.mode === 'select') {
      const point = stagePoint(event.clientX, event.clientY);
      let preview: Annotation;
      if (interaction.kind === 'move') {
        preview = moveAnnotation(
          interaction.original,
          point.x - interaction.start.x,
          point.y - interaction.start.y,
          page.width,
          page.height,
        );
      } else {
        preview = resizeAnnotation(
          interaction.original,
          interaction.handle || 'se',
          point,
          page.width,
          page.height,
        );
      }
      const moved =
        Math.abs(point.x - interaction.start.x) > 0.4 / zoom ||
        Math.abs(point.y - interaction.start.y) > 0.4 / zoom;
      if (moved) interaction.moved = true;
      interaction.preview = preview;
      selectionPreviewRef.current = preview;
      requestDraftPaint();
      updateSelectCursor(point);
      return;
    }

    if (interaction.mode === 'draw') {
      const coalesced =
        typeof event.nativeEvent.getCoalescedEvents === 'function'
          ? event.nativeEvent.getCoalescedEvents()
          : [];
      appendStrokePoints(interaction, coalesced.length > 0 ? coalesced : [event.nativeEvent]);
      return;
    }

    if (interaction.mode === 'shape') {
      const point = stagePoint(event.clientX, event.clientY);
      interaction.annotation.end = constrainShape(
        interaction.start,
        point,
        event.shiftKey,
        interaction.annotation.tool,
      );
      requestDraftPaint();
      return;
    }

    if (interaction.mode === 'erase') {
      const point = stagePoint(event.clientX, event.clientY);
      const points = samplePath(
        interaction.last,
        point,
        Math.max(1, interaction.radius * 0.35),
      );
      if (points.length > 0) onErasePath(page.id, points, interaction.radius);
      interaction.last = point;
      return;
    }

    if (interaction.mode === 'laser') {
      const point = stagePoint(event.clientX, event.clientY);
      if (Math.hypot(point.x - interaction.last.x, point.y - interaction.last.y) < 0.6 / zoom) {
        return;
      }
      laserPointsRef.current = [
        ...laserPointsRef.current,
        {
          x: point.x,
          y: point.y,
          time: performance.now(),
          stroke: laserStrokeRef.current,
        },
      ];
      interaction.last = point;
      ensureLaserLoop();
    }
  };

  const finishInteraction = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const interaction = interactionRef.current;
    if (!interaction) {
      setIsPanning(false);
      return;
    }
    if (interaction.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
    interactionRef.current = null;

    if (interaction.mode === 'pan') {
      setIsPanning(false);
      if (pageStageRef.current) pageStageRef.current.style.cursor = '';
      return;
    }
    if (interaction.mode === 'laser') return;
    if (interaction.mode === 'erase') {
      if (!cancelled) {
        const point = stagePoint(event.clientX, event.clientY);
        const points = samplePath(
          interaction.last,
          point,
          Math.max(1, interaction.radius * 0.35),
        );
        if (points.length > 0) onErasePath(page.id, points, interaction.radius);
      }
      onEraseEnd();
      return;
    }
    if (interaction.mode === 'select') {
      if (!cancelled && interaction.moved) {
        onUpdateAnnotation(page.id, interaction.preview);
      }
      selectionPreviewRef.current = null;
      requestDraftPaint();
      return;
    }
    if (cancelled) {
      clearDraft();
      return;
    }

    if (interaction.mode === 'draw') {
      const next = makePoint(event, interaction.last, interaction.pressure);
      if (
        Math.hypot(
          next.point.x - interaction.last.x,
          next.point.y - interaction.last.y,
        ) > 0.05
      ) {
        interaction.annotation.points.push(next.point);
      }
      onAddAnnotation(page.id, {
        ...interaction.annotation,
        points: [...interaction.annotation.points],
      });
      clearDraft();
      return;
    }

    if (interaction.mode === 'shape') {
      const annotation = interaction.annotation;
      const point = stagePoint(event.clientX, event.clientY);
      annotation.end = constrainShape(
        interaction.start,
        point,
        event.shiftKey,
        annotation.tool,
      );
      if (
        Math.abs(annotation.end.x - annotation.start.x) > 0.8 ||
        Math.abs(annotation.end.y - annotation.start.y) > 0.8
      ) {
        onAddAnnotation(page.id, { ...annotation });
      }
      clearDraft();
    }
  };

  const onDoubleClick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== 'select' || textEditorRef.current) return;
    const point = stagePoint(event.clientX, event.clientY);
    const text = findTextAnnotation(page, doc.layers, point, 6 / zoom);
    if (text) {
      event.preventDefault();
      event.stopPropagation();
      onActivatePage();
      setSelectedId(text.id);
      selectionPreviewRef.current = null;
      openExistingTextEditor(text);
    }
  };

  useEffect(() => {
    if (!active || !selectedId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (document.querySelector('.modal-backdrop, .busy-overlay')) return;
      if (event.key === 'Escape') {
        setSelectedId(null);
        selectionPreviewRef.current = null;
        requestDraftPaint();
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        onDeleteAnnotation(page.id, selectedId);
        setSelectedId(null);
        selectionPreviewRef.current = null;
        requestDraftPaint();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, onDeleteAnnotation, page.id, requestDraftPaint, selectedId]);

  const onPointerLeave = () => {
    if (!interactionRef.current) {
      hideCursor();
      if (pageStageRef.current && tool === 'select') pageStageRef.current.style.cursor = '';
    }
  };

  const customCursorTool = ['pen', 'pencil', 'highlighter', 'eraser', 'laser'].includes(tool);
  const cursorClass =
    tool === 'text'
      ? 'cursor-text'
      : tool === 'pan'
        ? isPanning
          ? 'cursor-grabbing'
          : 'cursor-grab'
        : tool === 'select'
          ? 'cursor-default'
          : customCursorTool
            ? 'cursor-none'
            : 'cursor-crosshair';

  return (
    <div
      ref={pageStageRef}
      className={`page-stage ${isPanning ? 'is-panning' : ''} ${cursorClass}`}
      style={{
        ...backgroundStyle,
        width: pageCssWidth,
        height: pageCssHeight,
      }}
      data-page-id={page.id}
      data-page-number={pageNumber}
      data-selected={selectedId || ''}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finishInteraction(event, false)}
      onPointerCancel={(event) => finishInteraction(event, true)}
      onPointerLeave={onPointerLeave}
      onDoubleClick={onDoubleClick}
      onContextMenu={(event) => event.preventDefault()}
      aria-label={`第 ${pageNumber} 页`}
    >
      <canvas ref={pdfCanvasRef} className="page-canvas pdf-canvas" />
      <canvas ref={inkCanvasRef} className="page-canvas ink-canvas" />
      <canvas ref={draftCanvasRef} className="page-canvas draft-canvas" />
      <canvas ref={laserCanvasRef} className="page-canvas laser-canvas" />
      {textEditor && (
        <TextEditor
          editor={textEditor}
          zoom={zoom}
          pageWidth={page.width}
          pageHeight={page.height}
          onChange={(value) =>
            setTextEditor((current) => (current ? { ...current, value } : current))
          }
          onCommit={commitText}
          onCancel={cancelText}
        />
      )}
      <div ref={cursorRef} className="brush-cursor" aria-hidden="true" />
    </div>
  );
}

function constrainShape(
  start: { x: number; y: number },
  end: { x: number; y: number },
  shift: boolean,
  tool: ShapeAnnotation['tool'],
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
    x: start.x + (dx < 0 ? -size : size),
    y: start.y + (dy < 0 ? -size : size),
  };
}

function samplePath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  step: number,
): Array<{ x: number; y: number }> {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const count = Math.max(1, Math.ceil(distance / step));
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 1; index <= count; index += 1) {
    points.push({
      x: from.x + ((to.x - from.x) * index) / count,
      y: from.y + ((to.y - from.y) * index) / count,
    });
  }
  return points;
}
