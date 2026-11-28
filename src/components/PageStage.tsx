import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { clamp } from '../lib/geometry';
import { paperCss } from '../lib/paper';
import type { PDFDocumentProxy } from '../lib/pdf';
import type {
  Annotation,
  AppSettings,
  Layer,
  NoteDoc,
  ToolId,
  ToolStyles,
} from '../types';
import PageCanvas from './PageCanvas';

interface PageStageProps {
  doc: NoteDoc;
  activePageId: string;
  pdf: PDFDocumentProxy | null;
  zoom: number;
  activeLayer: Layer | undefined;
  tool: ToolId;
  styles: ToolStyles;
  settings: AppSettings;
  scrollRequest: { pageId: string; nonce: number } | null;
  onZoomChange: (zoom: number) => void;
  onActivatePage: (pageId: string) => void;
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
  onViewportSize: (size: { width: number; height: number }) => void;
  onNotice: (message: string) => void;
  onPointerTypeChange: (type: string) => void;
}

interface ZoomFocus {
  pageId: string;
  pageX: number;
  pageY: number;
  screenX: number;
  screenY: number;
  zoom: number;
}

export default function PageStage({
  doc,
  activePageId,
  pdf,
  zoom,
  activeLayer,
  tool,
  styles,
  settings,
  scrollRequest,
  onZoomChange,
  onActivatePage,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onEraseStart,
  onErasePath,
  onEraseEnd,
  onViewportSize,
  onNotice,
  onPointerTypeChange,
}: PageStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const zoomFocusRef = useRef<ZoomFocus | null>(null);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 2.5));
  const [visiblePages, setVisiblePages] = useState<Set<string>>(
    () => new Set([activePageId]),
  );
  const continuous = settings.viewMode === 'continuous';
  const activePage = doc.pages.find((page) => page.id === activePageId) || doc.pages[0];
  const activeIndex = Math.max(
    0,
    doc.pages.findIndex((page) => page.id === activePageId),
  );
  const maxPageWidth = Math.max(...doc.pages.map((page) => page.width));
  const maxCssWidth = maxPageWidth * zoom;

  useEffect(() => {
    const handleResize = () => setDpr(Math.min(window.devicePixelRatio || 1, 2.5));
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      onViewportSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [onViewportSize]);

  useEffect(() => {
    if (!continuous) {
      setVisiblePages(new Set([activePageId]));
      return;
    }
    const viewport = viewportRef.current;
    const container = pagesRef.current;
    if (!viewport || !container) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisiblePages((current) => {
          const next = new Set(current);
          for (const entry of entries) {
            const id = (entry.target as HTMLElement).dataset.pageWrapper;
            if (!id) continue;
            if (entry.isIntersecting) next.add(id);
            else next.delete(id);
          }
          next.add(activePageId);
          return next;
        });
      },
      {
        root: viewport,
        rootMargin: '900px 0px',
        threshold: 0,
      },
    );
    for (const element of container.querySelectorAll<HTMLElement>('[data-page-wrapper]')) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [activePageId, continuous, doc.pages.length, zoom]);

  useEffect(() => {
    if (!continuous) return;
    const timer = window.setTimeout(() => {
      const target = pagesRef.current?.querySelector<HTMLElement>(
        `[data-page-wrapper="${activePageId}"]`,
      );
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [continuous, settings.viewMode]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const handleWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0018);
      const nextZoom = clamp(zoom * factor, 0.15, 5);
      if (Math.abs(nextZoom - zoom) < 0.0001) return;
      const target = (event.target as HTMLElement)?.closest<HTMLElement>('.page-stage');
      const fallback = viewport.querySelector<HTMLElement>('.page-stage');
      const pageStage = target || fallback;
      if (!pageStage) {
        onZoomChange(nextZoom);
        return;
      }
      const pageId = pageStage.dataset.pageId || activePageId;
      const rect = pageStage.getBoundingClientRect();
      const viewportRect = viewport.getBoundingClientRect();
      zoomFocusRef.current = {
        pageId,
        pageX: (event.clientX - rect.left) / zoom,
        pageY: (event.clientY - rect.top) / zoom,
        screenX: event.clientX - viewportRect.left,
        screenY: event.clientY - viewportRect.top,
        zoom: nextZoom,
      };
      onZoomChange(nextZoom);
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [activePageId, onZoomChange, zoom]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const pending = zoomFocusRef.current;
    if (!viewport || !pending || Math.abs(pending.zoom - zoom) > 0.0001) return;
    zoomFocusRef.current = null;
    const pageStage = viewport.querySelector<HTMLElement>(
      `[data-page-id="${pending.pageId}"]`,
    );
    if (!pageStage) return;
    const stageRect = pageStage.getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    const stageLeft = stageRect.left - viewportRect.left + viewport.scrollLeft;
    const stageTop = stageRect.top - viewportRect.top + viewport.scrollTop;
    viewport.scrollLeft = stageLeft + pending.pageX * zoom - pending.screenX;
    viewport.scrollTop = stageTop + pending.pageY * zoom - pending.screenY;
  }, [zoom]);

  useEffect(() => {
    if (!continuous || !scrollRequest) return;
    const timer = window.setTimeout(() => {
      const target = pagesRef.current?.querySelector<HTMLElement>(
        `[data-page-wrapper="${scrollRequest.pageId}"]`,
      );
      target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [continuous, scrollRequest]);

  const pageView = (page: (typeof doc.pages)[number], index: number) => {
    const isVisible = !continuous || visiblePages.has(page.id);
    const pageNumber = index + 1;
    const paperStyle = paperCss(doc.background, zoom);
    const frameStyle = {
      width: page.width * zoom,
      height: page.height * zoom,
    };
    return (
      <div
        key={page.id}
        className={`page-shell ${continuous ? 'continuous-shell' : ''} ${
          page.id === activePageId ? 'active' : ''
        }`}
        data-page-wrapper={page.id}
      >
        <div className="page-frame" style={frameStyle}>
          {isVisible ? (
            <PageCanvas
              doc={doc}
              page={page}
              pageNumber={pageNumber}
              pdf={pdf}
              zoom={zoom}
              dpr={dpr}
              active={page.id === activePageId}
              activeLayer={activeLayer}
              tool={tool}
              styles={styles}
              settings={settings}
              viewportRef={viewportRef}
              onActivatePage={() => onActivatePage(page.id)}
              onAddAnnotation={onAddAnnotation}
              onUpdateAnnotation={onUpdateAnnotation}
              onDeleteAnnotation={onDeleteAnnotation}
              onEraseStart={onEraseStart}
              onErasePath={onErasePath}
              onEraseEnd={onEraseEnd}
              onNotice={onNotice}
              onPointerTypeChange={onPointerTypeChange}
            />
          ) : (
            <div className="page-placeholder" style={paperStyle}>
              <span>第 {pageNumber} 页</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={viewportRef}
      className={`canvas-viewport ${settings.showDotGrid ? 'with-dot-grid' : ''} ${
        continuous ? 'continuous-view' : 'single-view'
      }`}
    >
      {continuous ? (
        <div className="canvas-scroll-content continuous-content">
          <div className="continuous-pages" ref={pagesRef} style={{ width: maxCssWidth }}>
            {doc.pages.map(pageView)}
          </div>
        </div>
      ) : (
        <div className="canvas-scroll-content">
          {activePage ? pageView(activePage, activeIndex) : null}
        </div>
      )}
    </div>
  );
}
