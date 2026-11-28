import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import BrushPanel from './components/BrushPanel';
import LayersPanel from './components/LayersPanel';
import LibrarySetupModal from './components/LibrarySetupModal';
import PageStage from './components/PageStage';
import PageToolbar from './components/PageToolbar';
import SettingsModal from './components/SettingsModal';
import ToolRail from './components/ToolRail';
import TopBar from './components/TopBar';
import WelcomeScreen from './components/WelcomeScreen';
import {
  COLOR_PALETTE,
  DEFAULT_BACKGROUND,
  DEFAULT_SETTINGS,
  DRAW_TOOLS,
  widthRange,
} from './constants';
import { clamp, eraseAt } from './lib/geometry';
import { exportPdfBytes } from './lib/export';
import {
  addLayer,
  createBlankDocument,
  createDocumentFromPdf,
  insertBlankPage,
  moveLayer,
  nextLayerName,
  removePage,
  touchDoc,
  updateLayer,
  updatePage,
} from './lib/model';
import type { PDFDocumentProxy } from './lib/pdf';
import { destroyPdfDocument, loadPdfDocument, readPdfPageSizes } from './lib/pdf';
import { fileSafeTitle, parseProject, serializeProject, bytesToBase64 } from './lib/project';
import { findActionForShortcut, isEditableTarget } from './lib/shortcuts';
import { loadSession, saveSessionDoc, saveSessionPdf } from './lib/storage';
import { useHistoryState } from './hooks/useHistoryState';
import { useSettings } from './hooks/useSettings';
import { useToolStyles } from './hooks/useToolStyles';

async function saveRecoverySnapshot(
  doc: NoteDoc,
  filePath: string | null,
  pdfName: string | null,
) {
  try {
    await saveSessionDoc(doc, filePath, pdfName);
    return true;
  } catch (error) {
    // IndexedDB can be unavailable in restricted Windows sessions. The real
    // .inknote file save must still be attempted.
    console.warn('[inknote] recovery snapshot unavailable:', error);
    return false;
  }
}
import type {
  Annotation,
  AppSettings,
  DrawTool,
  LibraryInfo,
  NoteBackground,
  NoteDoc,
  ToolId,
} from './types';

type SaveState = 'saved' | 'saving' | 'unsaved';
type FitMode = 'custom' | 'width' | 'page';
type ToastTone = 'info' | 'success' | 'error';

interface BusyState {
  title: string;
  detail?: string;
  progress?: number;
}

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

function isDrawableTool(tool: ToolId): tool is DrawTool {
  return (DRAW_TOOLS as string[]).includes(tool);
}

function stripPdfExtension(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'PDF 笔记';
}

function downloadBytes(name: string, bytes: Uint8Array, mime: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function downloadText(name: string, text: string): void {
  downloadBytes(name, new TextEncoder().encode(text), 'application/json');
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export default function App() {
  const { settings, setSettings } = useSettings();
  const { styles, setStyles } = useToolStyles();
  const history = useHistoryState<NoteDoc | null>(null);
  const doc = history.present;

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState('');
  const [activeLayerId, setActiveLayerId] = useState('');
  const [tool, setTool] = useState<ToolId>('pen');
  const [lastDrawTool, setLastDrawTool] = useState<DrawTool>('pen');
  const [zoom, setZoom] = useState(1.15);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [scrollRequest, setScrollRequest] = useState<{ pageId: string; nonce: number } | null>(
    null,
  );
  const [panelOpen, setPanelOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState<BusyState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [lastPointerType, setLastPointerType] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [libraryInfo, setLibraryInfo] = useState<LibraryInfo | null>(null);
  const [librarySetupOpen, setLibrarySetupOpen] = useState(false);
  const [librarySetupError, setLibrarySetupError] = useState<string | null>(null);
  const libraryDirectory = libraryInfo?.directory ?? null;
  const libraryReady = Boolean(
    libraryInfo?.configured && libraryInfo.writable && libraryInfo.directory,
  );

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const eraseBaseRef = useRef<NoteDoc | null>(null);
  const eraseLayerIdsRef = useRef<Set<string>>(new Set());
  const filePathRef = useRef<string | null>(null);
  const pdfBase64Ref = useRef<string | null>(null);
  const diskSaveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const toastTimerRef = useRef(0);
  const importActionRef = useRef<
    (name: string, bytes: Uint8Array, path?: string | null) => Promise<void>
  >(async () => undefined);
  const openProjectActionRef = useRef<
    (json: string, path: string | null) => Promise<void>
  >(async () => undefined);

  const pageIndex = doc
    ? Math.max(
        0,
        doc.pages.findIndex((page) => page.id === activePageId),
      )
    : 0;
  const currentPage = doc ? doc.pages[pageIndex] || doc.pages[0] : null;
  const activeLayer = doc?.layers.find((layer) => layer.id === activeLayerId);
  const styleTool: DrawTool = isDrawableTool(tool) ? tool : lastDrawTool;
  const docTitle = doc?.title;

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applyLibraryDirectory = useCallback((directory: string | null) => {
    if (!directory) return;
    setLibraryInfo((current) => ({
      directory,
      suggested: current?.suggested || directory,
      configured: true,
      writable: true,
    }));
    setLibrarySetupOpen(false);
    setLibrarySetupError(null);
  }, []);

  const replacePdfProxy = useCallback(async (bytes: Uint8Array | null) => {
    if (!bytes) {
      const old = pdfDocRef.current;
      pdfDocRef.current = null;
      setPdfDoc(null);
      await destroyPdfDocument(old);
      return null;
    }
    const next = await loadPdfDocument(bytes);
    const old = pdfDocRef.current;
    pdfDocRef.current = next;
    setPdfDoc(next);
    if (old) await destroyPdfDocument(old);
    return next;
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (window.inknote) {
        try {
          const library = await window.inknote.getLibrary();
          if (alive) {
            setLibraryInfo(library);
            if (!library.configured || !library.writable) {
              if (library.configured && library.error) {
                setLibrarySetupError(
                  `原保存位置不可用：${library.error}。请重新选择文件夹。`,
                );
              }
              setLibrarySetupOpen(true);
            }
          }
        } catch (error) {
          console.error(error);
          if (alive) setLibrarySetupOpen(true);
        }
      }
      try {
        const session = await loadSession();
        if (!alive || !session) return;
        history.reset(session.doc);
        setActivePageId(session.doc.pages[0].id);
        setActiveLayerId(session.doc.layers[session.doc.layers.length - 1].id);
        setPdfName(session.pdfName);
        const restoredPath =
          session.filePath && /\.inknote$/i.test(session.filePath)
            ? session.filePath
            : null;
        filePathRef.current = restoredPath;
        setFilePath(restoredPath);
        setLastSavedAt(session.savedAt);
        setSaveState('saved');
        if (session.pdfBytes) {
          setPdfBytes(session.pdfBytes);
          try {
            await replacePdfProxy(session.pdfBytes);
          } catch {
            if (alive) notify('上次的 PDF 无法恢复，批注仍然保留', 'error');
          }
        }
      } catch (error) {
        console.error(error);
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [history.reset, notify, replacePdfProxy]);

  useEffect(() => {
    filePathRef.current = filePath;
  }, [filePath]);

  useEffect(() => {
    pdfBase64Ref.current = pdfBytes ? bytesToBase64(pdfBytes) : null;
  }, [pdfBytes]);

  useEffect(() => {
    return () => {
      const current = pdfDocRef.current;
      pdfDocRef.current = null;
      if (current) destroyPdfDocument(current).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!doc) return;
    if (!doc.pages.some((page) => page.id === activePageId)) {
      setActivePageId(doc.pages[0].id);
    }
    if (!doc.layers.some((layer) => layer.id === activeLayerId)) {
      setActiveLayerId(doc.layers[doc.layers.length - 1].id);
    }
  }, [activeLayerId, activePageId, doc]);

  useEffect(() => {
    if (!docTitle) return;
    document.title = `${docTitle} — InkNote 墨记`;
    window.inknote?.setTitle(docTitle).catch(() => undefined);
  }, [docTitle]);

  useEffect(() => {
    if (booting || !doc || !settings.autosave) {
      if (!booting && doc && !settings.autosave) setSaveState('unsaved');
      return;
    }
    setSaveState('saving');
    const timer = window.setTimeout(async () => {
      try {
        await saveRecoverySnapshot(doc, filePathRef.current, pdfName);
        const canWriteDisk = Boolean(window.inknote && (libraryReady || filePathRef.current));
        if (window.inknote && canWriteDisk) {
          const json = serializeProject(doc, pdfBytes, pdfName, pdfBase64Ref.current);
          const task = diskSaveChainRef.current.then(() =>
            window.inknote!.saveNote({
              json,
              fileName: `${fileSafeTitle(doc.title)}.inknote`,
              currentPath: filePathRef.current,
            }),
          );
          diskSaveChainRef.current = task.catch(() => undefined);
          const result = await task;
          filePathRef.current = result.path;
          setFilePath(result.path);
          applyLibraryDirectory(result.directory);
          await saveRecoverySnapshot(doc, result.path, pdfName);
          setSaveState('saved');
        } else {
          setSaveState('unsaved');
        }
        setLastSavedAt(Date.now());
      } catch (error) {
        console.error(error);
        setSaveState('unsaved');
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    applyLibraryDirectory,
    booting,
    doc,
    libraryReady,
    pdfBytes,
    pdfName,
    settings.autosave,
  ]);

  useEffect(() => {
    if (booting) return;
    saveSessionPdf(pdfBytes, pdfName).catch((error) => console.error(error));
  }, [booting, pdfBytes, pdfName]);

  useEffect(() => {
    if (!doc || fitMode === 'custom' || viewportSize.width < 10) return;
    const horizontalPadding = 104;
    const verticalPadding = 86;
    const availableWidth = Math.max(200, viewportSize.width - horizontalPadding);
    const availableHeight = Math.max(200, viewportSize.height - verticalPadding);
    const pages =
      settings.viewMode === 'continuous'
        ? doc.pages
        : [currentPage || doc.pages[0]];
    const widest = Math.max(...pages.map((page) => page.width));
    const tallest = Math.max(...pages.map((page) => page.height));
    const next =
      fitMode === 'width'
        ? availableWidth / widest
        : Math.min(availableWidth / widest, availableHeight / tallest);
    setZoom(clamp(next, 0.15, 5));
  }, [
    currentPage,
    doc,
    fitMode,
    settings.viewMode,
    viewportSize.height,
    viewportSize.width,
  ]);

  const apply = history.apply;
  const commitFrom = history.commitFrom;

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((current) => ({ ...current, ...patch }));
    },
    [setSettings],
  );

  const resetSettings = useCallback(() => {
    setSettings(structuredClone(DEFAULT_SETTINGS));
    apply((current) =>
      current
        ? {
            ...current,
            background: { ...DEFAULT_BACKGROUND },
            updatedAt: Date.now(),
          }
        : current,
    );
    notify('已恢复默认设置', 'success');
  }, [apply, notify, setSettings]);

  const updateBackground = useCallback(
    (patch: Partial<NoteBackground>) => {
      apply(
        (current) =>
          current
            ? {
                ...current,
                background: { ...current.background, ...patch },
                updatedAt: Date.now(),
              }
            : current,
      );
    },
    [apply],
  );

  const toggleViewMode = useCallback(() => {
    updateSettings({
      viewMode: settings.viewMode === 'continuous' ? 'single' : 'continuous',
    });
    setFitMode('width');
  }, [settings.viewMode, updateSettings]);

  const openLibrary = useCallback(async () => {
    if (!window.inknote) {
      notify('浏览器模式不支持打开笔记库文件夹', 'error');
      return;
    }
    if (!libraryReady) {
      setLibrarySetupError(null);
      setLibrarySetupOpen(true);
      return;
    }
    try {
      const directory = await window.inknote.openLibrary();
      applyLibraryDirectory(directory);
    } catch (error) {
      notify(`无法打开笔记库：${(error as Error).message}`, 'error');
    }
  }, [applyLibraryDirectory, libraryReady, notify]);

  const chooseLibrary = useCallback(async (): Promise<boolean> => {
    if (!window.inknote) {
      notify('浏览器模式不支持选择笔记库文件夹', 'error');
      return false;
    }
    try {
      setLibrarySetupError(null);
      const directory = await window.inknote.chooseLibrary();
      if (!directory) return false;
      applyLibraryDirectory(directory);
      setSaveState('unsaved');
      notify('笔记库位置已更新，正在保存当前笔记', 'success');
      return true;
    } catch (error) {
      const message = `无法选择笔记库：${(error as Error).message}`;
      setLibrarySetupError(message);
      notify(message, 'error');
      return false;
    }
  }, [applyLibraryDirectory, notify]);

  const buildProjectJson = useCallback(
    (targetDoc: NoteDoc) =>
      serializeProject(targetDoc, pdfBytes, pdfName, pdfBase64Ref.current),
    [pdfBytes, pdfName],
  );

  const persistNoteToDisk = useCallback(
    async (targetDoc: NoteDoc): Promise<string | null> => {
      if (!window.inknote) return null;
      const json = buildProjectJson(targetDoc);
      const task = diskSaveChainRef.current.then(() =>
        window.inknote!.saveNote({
          json,
          fileName: `${fileSafeTitle(targetDoc.title)}.inknote`,
          currentPath: filePathRef.current,
        }),
      );
      diskSaveChainRef.current = task.catch(() => undefined);
      const result = await task;
      filePathRef.current = result.path;
      setFilePath(result.path);
      applyLibraryDirectory(result.directory);
      return result.path;
    },
    [applyLibraryDirectory, buildProjectJson],
  );

  const selectTool = useCallback((next: ToolId) => {
    setTool(next);
    if (isDrawableTool(next)) setLastDrawTool(next);
  }, []);

  const updateActiveStyle = useCallback(
    (patch: Partial<(typeof styles)[DrawTool]>) => {
      setStyles((current) => ({
        ...current,
        [styleTool]: {
          ...current[styleTool],
          ...patch,
        },
      }));
    },
    [setStyles, styleTool],
  );

  const setActiveColor = useCallback(
    (color: string) => updateActiveStyle({ color }),
    [updateActiveStyle],
  );

  const setActiveWidth = useCallback(
    (value: number) => {
      const range = widthRange(styleTool);
      updateActiveStyle({
        width: Math.round(clamp(value, range.min, range.max) / range.step) * range.step,
      });
    },
    [styleTool, updateActiveStyle],
  );

  const stepWidth = useCallback(
    (direction: -1 | 1) => {
      const range = widthRange(styleTool);
      setStyles((current) => {
        const style = current[styleTool];
        const next = clamp(
          style.width + direction * range.step * 2,
          range.min,
          range.max,
        );
        return {
          ...current,
          [styleTool]: {
            ...style,
            width: Math.round(next / range.step) * range.step,
          },
        };
      });
    },
    [setStyles, styleTool],
  );

  const addAnnotation = useCallback(
    (pageId: string, annotation: Annotation) => {
      apply((current) => {
        if (!current) return current;
        return updatePage(current, pageId, (page) => ({
          ...page,
          annotations: [...page.annotations, annotation],
        }));
      });
    },
    [apply],
  );

  const updateAnnotation = useCallback(
    (pageId: string, annotation: Annotation) => {
      apply((current) => {
        if (!current) return current;
        return updatePage(current, pageId, (page) => ({
          ...page,
          annotations: page.annotations.map((item) =>
            item.id === annotation.id ? annotation : item,
          ),
        }));
      });
    },
    [apply],
  );

  const deleteAnnotation = useCallback(
    (pageId: string, annotationId: string) => {
      apply((current) => {
        if (!current) return current;
        return updatePage(current, pageId, (page) => ({
          ...page,
          annotations: page.annotations.filter((item) => item.id !== annotationId),
        }));
      });
    },
    [apply],
  );

  const beginErase = useCallback(
    (pageId: string) => {
      if (!doc) return;
      eraseBaseRef.current = doc;
      if (settings.eraserScope === 'layer') {
        eraseLayerIdsRef.current = new Set(
          activeLayer && activeLayer.visible && !activeLayer.locked ? [activeLayer.id] : [],
        );
      } else {
        eraseLayerIdsRef.current = new Set(
          doc.layers
            .filter((layer) => layer.visible && !layer.locked)
            .map((layer) => layer.id),
        );
      }
      void pageId;
    },
    [activeLayer, doc, settings.eraserScope],
  );

  const erasePath = useCallback(
    (pageId: string, points: Array<{ x: number; y: number }>, radius: number) => {
      const layerIds = eraseLayerIdsRef.current;
      if (layerIds.size === 0) return;
      apply((current) => {
        if (!current) return current;
        return updatePage(current, pageId, (page) => {
          let nextPage = page;
          for (const point of points) {
            nextPage = eraseAt(nextPage, layerIds, point.x, point.y, radius).page;
          }
          return nextPage;
        });
      }, false);
    },
    [apply],
  );

  const endErase = useCallback(() => {
    const base = eraseBaseRef.current;
    eraseBaseRef.current = null;
    if (base) commitFrom(base);
  }, [commitFrom]);

  const addBlankPage = useCallback(() => {
    if (!doc || !currentPage) return;
    const { doc: next, page } = insertBlankPage(
      doc,
      pageIndex,
      currentPage.width,
      currentPage.height,
    );
    apply(() => next);
    setActivePageId(page.id);
    setScrollRequest({ pageId: page.id, nonce: Date.now() });
    notify('已插入空白页', 'success');
  }, [apply, currentPage, doc, notify, pageIndex]);

  const deleteCurrentPage = useCallback(() => {
    if (!doc || !currentPage || doc.pages.length <= 1) return;
    if (
      currentPage.annotations.length > 0 &&
      !window.confirm('当前页面有批注，确定删除这一页吗？删除后仍可撤销。')
    ) {
      return;
    }
    const neighbor = doc.pages[pageIndex - 1] || doc.pages[pageIndex + 1];
    apply((current) => (current ? removePage(current, currentPage.id) : current));
    if (neighbor) {
      setActivePageId(neighbor.id);
      setScrollRequest({ pageId: neighbor.id, nonce: Date.now() });
    }
    notify('已删除当前页，可撤销');
  }, [apply, currentPage, doc, notify, pageIndex]);

  const renameDocument = useCallback(
    (title: string) => {
      apply(
        (current) => (current ? { ...current, title, updatedAt: Date.now() } : current),
        false,
      );
    },
    [apply],
  );

  const addNewLayer = useCallback(() => {
    if (!doc) return;
    const { doc: next, layer } = addLayer(doc, nextLayerName(doc));
    apply(() => next);
    setActiveLayerId(layer.id);
    notify(`已新建「${layer.name}」`, 'success');
  }, [apply, doc, notify]);

  const toggleLayerVisibility = useCallback(
    (layerId: string) => {
      apply((current) =>
        current
          ? updateLayer(current, layerId, (layer) => ({
              ...layer,
              visible: !layer.visible,
            }))
          : current,
      );
    },
    [apply],
  );

  const toggleLayerLock = useCallback(
    (layerId: string) => {
      apply((current) =>
        current
          ? updateLayer(current, layerId, (layer) => ({
              ...layer,
              locked: !layer.locked,
            }))
          : current,
      );
    },
    [apply],
  );

  const renameLayer = useCallback(
    (layerId: string, name: string) => {
      apply((current) =>
        current ? updateLayer(current, layerId, (layer) => ({ ...layer, name })) : current,
      );
    },
    [apply],
  );

  const deleteLayer = useCallback(
    (layerId: string) => {
      if (!doc || doc.layers.length <= 1) return;
      const index = doc.layers.findIndex((layer) => layer.id === layerId);
      if (index < 0) return;
      const next = doc.layers[index - 1] || doc.layers[index + 1];
      apply((current) =>
        current
          ? touchDoc({
              ...current,
              layers: current.layers.filter((layer) => layer.id !== layerId),
              pages: current.pages.map((page) => ({
                ...page,
                annotations: page.annotations.filter(
                  (annotation) => annotation.layerId !== layerId,
                ),
              })),
            })
          : current,
      );
      setActiveLayerId(next.id);
      notify('图层及其批注已删除，可撤销');
    },
    [apply, doc, notify],
  );

  const handleMoveLayer = useCallback(
    (layerId: string, delta: -1 | 1) => {
      apply((current) => (current ? moveLayer(current, layerId, delta) : current));
    },
    [apply],
  );

  const setLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      apply((current) =>
        current
          ? updateLayer(current, layerId, (layer) => ({ ...layer, opacity }))
          : current,
      );
    },
    [apply],
  );

  const clearLayerOnPage = useCallback(
    (layerId: string) => {
      if (!currentPage) return;
      const count = currentPage.annotations.filter(
        (annotation) => annotation.layerId === layerId,
      ).length;
      if (count === 0) {
        notify('当前页的此图层还没有批注');
        return;
      }
      if (!window.confirm(`清空当前页该图层的 ${count} 条批注？此操作可撤销。`)) return;
      apply((current) =>
        current
          ? updatePage(current, currentPage.id, (page) => ({
              ...page,
              annotations: page.annotations.filter(
                (annotation) => annotation.layerId !== layerId,
              ),
            }))
          : current,
      );
      notify('已清空当前页的此图层');
    },
    [apply, currentPage, notify],
  );

  const showAllLayers = useCallback(() => {
    apply((current) =>
      current
        ? touchDoc({
            ...current,
            layers: current.layers.map((layer) => ({ ...layer, visible: true })),
          })
        : current,
    );
  }, [apply]);

  const undo = history.undo;
  const redo = history.redo;

  const navigatePage = useCallback(
    (nextIndex: number) => {
      if (!doc) return;
      const index = Math.max(0, Math.min(doc.pages.length - 1, nextIndex));
      const page = doc.pages[index];
      setActivePageId(page.id);
      setScrollRequest({ pageId: page.id, nonce: Date.now() });
    },
    [doc],
  );

  const zoomBy = useCallback((factor: number) => {
    setFitMode('custom');
    setZoom((current) => clamp(current * factor, 0.15, 5));
  }, []);

  const fitWidth = useCallback(() => {
    setFitMode('width');
  }, []);

  const fitPage = useCallback(() => {
    setFitMode('page');
  }, []);

  const handleZoomChange = useCallback((next: number) => {
    setFitMode('custom');
    setZoom(next);
  }, []);

  const handleViewportSize = useCallback((size: { width: number; height: number }) => {
    setViewportSize((current) =>
      current.width === size.width && current.height === size.height ? current : size,
    );
  }, []);

  const handlePointerType = useCallback((type: string) => {
    setLastPointerType((current) => (current === type ? current : type));
  }, []);

  const activatePage = useCallback((pageId: string) => {
    setActivePageId(pageId);
  }, []);

  const confirmReplace = useCallback(
    (actionLabel: string) => {
      if (!doc) return true;
      const hasAnnotations = doc.pages.some((page) => page.annotations.length > 0);
      if (!hasAnnotations && !pdfName) return true;
      return window.confirm(`${actionLabel}将替换当前笔记，未保存的批注会丢失。是否继续？`);
    },
    [doc, pdfName],
  );

  const importPdfBytes = useCallback(
    async (name: string, bytes: Uint8Array, path: string | null = null) => {
      if (!confirmReplace('导入 PDF ')) return;
      setBusy({ title: '正在解析 PDF', detail: name });
      let nextPdf: PDFDocumentProxy | null = null;
      try {
        nextPdf = await loadPdfDocument(bytes);
        const sizes = await readPdfPageSizes(nextPdf);
        if (sizes.length === 0) throw new Error('PDF 中没有页面');
        const nextDoc = createDocumentFromPdf(stripPdfExtension(name), sizes);
        const old = pdfDocRef.current;
        pdfDocRef.current = nextPdf;
        setPdfDoc(nextPdf);
        setPdfBytes(bytes);
        setPdfName(name);
        filePathRef.current = null;
        setFilePath(null);
        history.reset(nextDoc);
        setActivePageId(nextDoc.pages[0].id);
        setActiveLayerId(nextDoc.layers[0].id);
        setFitMode('width');
        setZoom(1.15);
        setLastSavedAt(null);
        setSaveState('unsaved');
        setScrollRequest({ pageId: nextDoc.pages[0].id, nonce: Date.now() });
        if (old && old !== nextPdf) destroyPdfDocument(old).catch(() => undefined);
        notify(`已导入 ${sizes.length} 页 PDF`, 'success');
        void path;
      } catch (error) {
        console.error(error);
        if (nextPdf && nextPdf !== pdfDocRef.current) {
          destroyPdfDocument(nextPdf).catch(() => undefined);
        }
        notify(`PDF 导入失败：${(error as Error).message || '未知错误'}`, 'error');
      } finally {
        setBusy(null);
      }
    },
    [confirmReplace, history.reset, notify],
  );
  importActionRef.current = importPdfBytes;

  const choosePdf = useCallback(async () => {
    if (window.inknote) {
      try {
        const opened = await window.inknote.openPdf();
        if (!opened) return;
        await importActionRef.current(
          opened.name,
          new Uint8Array(opened.data),
          opened.path,
        );
      } catch (error) {
        notify(`无法打开 PDF：${(error as Error).message}`, 'error');
      }
      return;
    }
    pdfInputRef.current?.click();
  }, [notify]);

  const openProjectPayload = useCallback(
    async (json: string, path: string | null) => {
      if (!confirmReplace('打开项目')) return;
      setBusy({ title: '正在打开笔记项目' });
      let nextPdf: PDFDocumentProxy | null = null;
      try {
        const payload = parseProject(json);
        if (payload.pdfBytes) {
          nextPdf = await loadPdfDocument(payload.pdfBytes);
          const pageCount = nextPdf.numPages;
          const invalid = payload.doc.pages.find(
            (page) => page.pdfPageIndex && page.pdfPageIndex > pageCount,
          );
          if (invalid) throw new Error('项目中的 PDF 页数与文档不一致');
        }
        const old = pdfDocRef.current;
        pdfDocRef.current = nextPdf;
        setPdfDoc(nextPdf);
        setPdfBytes(payload.pdfBytes);
        setPdfName(payload.pdfName);
        filePathRef.current = path;
        setFilePath(path);
        history.reset(payload.doc);
        setActivePageId(payload.doc.pages[0].id);
        setActiveLayerId(payload.doc.layers[payload.doc.layers.length - 1].id);
        setFitMode('width');
        setZoom(1.15);
        setLastSavedAt(Date.now());
        setSaveState('saved');
        setScrollRequest({ pageId: payload.doc.pages[0].id, nonce: Date.now() });
        if (old && old !== nextPdf) destroyPdfDocument(old).catch(() => undefined);
        notify('项目已打开', 'success');
      } catch (error) {
        console.error(error);
        if (nextPdf && nextPdf !== pdfDocRef.current) {
          destroyPdfDocument(nextPdf).catch(() => undefined);
        }
        notify(`打开项目失败：${(error as Error).message || '文件格式不正确'}`, 'error');
      } finally {
        setBusy(null);
      }
    },
    [confirmReplace, history.reset, notify],
  );
  openProjectActionRef.current = openProjectPayload;

  const chooseProject = useCallback(async () => {
    if (window.inknote) {
      try {
        const opened = await window.inknote.openProject();
        if (!opened) return;
        await openProjectActionRef.current(opened.json, opened.path);
      } catch (error) {
        notify(`无法打开项目：${(error as Error).message}`, 'error');
      }
      return;
    }
    projectInputRef.current?.click();
  }, [notify]);

  const newBlankDocument = useCallback(() => {
    if (!confirmReplace('新建空白笔记')) return;
    const next = createBlankDocument();
    history.reset(next);
    const old = pdfDocRef.current;
    pdfDocRef.current = null;
    setPdfDoc(null);
    setPdfBytes(null);
    setPdfName(null);
    filePathRef.current = null;
    setFilePath(null);
    setActivePageId(next.pages[0].id);
    setActiveLayerId(next.layers[0].id);
    setFitMode('width');
    setLastSavedAt(null);
    setSaveState('unsaved');
    setScrollRequest({ pageId: next.pages[0].id, nonce: Date.now() });
    if (old) destroyPdfDocument(old).catch(() => undefined);
    notify('已新建空白笔记', 'success');
  }, [confirmReplace, history.reset, notify]);

  const saveProject = useCallback(async () => {
    if (!doc) return;
    if (window.inknote && !libraryReady && !filePathRef.current) {
      setLibrarySetupError('请先选择笔记库文件夹，再保存笔记');
      setLibrarySetupOpen(true);
      notify('请先选择笔记保存位置', 'error');
      return;
    }
    setSaveState('saving');
    try {
      await saveRecoverySnapshot(doc, filePathRef.current, pdfName);
      if (window.inknote) {
        const target = await persistNoteToDisk(doc);
        if (target) {
          await saveRecoverySnapshot(doc, target, pdfName);
          setSaveState('saved');
          setLastSavedAt(Date.now());
          notify(`已保存：${target.split(/[\\/]/).pop()}`, 'success');
        }
      } else {
        const json = buildProjectJson(doc);
        downloadText(`${fileSafeTitle(doc.title)}.inknote`, json);
        setSaveState('saved');
        setLastSavedAt(Date.now());
        notify('已下载项目文件', 'success');
      }
    } catch (error) {
      console.error(error);
      setSaveState('unsaved');
      notify(`保存失败：${(error as Error).message}`, 'error');
    }
  }, [buildProjectJson, doc, libraryReady, notify, pdfName, persistNoteToDisk]);

  const saveAsProject = useCallback(async () => {
    if (!doc) return;
    const json = buildProjectJson(doc);
    const suggestedName = `${fileSafeTitle(doc.title)}.inknote`;
    try {
      if (!window.inknote) {
        downloadText(suggestedName, json);
        notify('已下载笔记副本', 'success');
        return;
      }
      const target = await window.inknote.saveProject({
        json,
        filePath: null,
        suggestedName,
      });
      if (!target) return;
      filePathRef.current = target;
      setFilePath(target);
      await saveRecoverySnapshot(doc, target, pdfName);
      setSaveState('saved');
      setLastSavedAt(Date.now());
      notify(`副本已保存：${target.split(/[\\/]/).pop()}`, 'success');
    } catch (error) {
      console.error(error);
      notify(`另存失败：${(error as Error).message}`, 'error');
    }
  }, [buildProjectJson, doc, notify, pdfName]);

  const exportPdf = useCallback(async () => {
    if (!doc) return;
    setBusy({ title: '正在合成批注页面', detail: `0 / ${doc.pages.length}`, progress: 0 });
    try {
      const bytes = await exportPdfBytes(doc, pdfDoc, (done, total) => {
        setBusy({
          title: '正在合成批注页面',
          detail: `${done} / ${total}`,
          progress: done / total,
        });
      });
      const suggestedName = `${fileSafeTitle(doc.title)}-批注.pdf`;
      if (window.inknote) {
        setBusy({ title: '正在写入 PDF 文件', progress: 1 });
        const target = await window.inknote.exportPdf({
          data: bytes,
          suggestedName,
        });
        if (!target) return;
        notify('PDF 已导出', 'success');
      } else {
        downloadBytes(suggestedName, bytes, 'application/pdf');
        notify('PDF 已下载', 'success');
      }
    } catch (error) {
      console.error(error);
      notify(`导出失败：${(error as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  }, [doc, notify, pdfDoc]);

  const handlePdfInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await importActionRef.current(file.name, await readFileBytes(file), null);
  };

  const handleProjectInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await openProjectActionRef.current(await file.text(), null);
  };

  useEffect(() => {
    let depth = 0;
    const handleDragEnter = (event: globalThis.DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      depth += 1;
      setIsDragging(true);
    };
    const handleDragOver = (event: globalThis.DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const handleDragLeave = (event: globalThis.DragEvent) => {
      event.preventDefault();
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };
    const handleDrop = (event: globalThis.DragEvent) => {
      event.preventDefault();
      depth = 0;
      setIsDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      if (/\.pdf$/i.test(file.name)) {
        readFileBytes(file).then((bytes) => importActionRef.current(file.name, bytes, null));
      } else if (/\.inknote$/i.test(file.name)) {
        file.text().then((json) => openProjectActionRef.current(json, null));
      } else {
        notify('请拖入 PDF 或 .inknote 笔记文件', 'error');
      }
    };
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [notify]);

  const shortcuts = settings.shortcuts;
  const actionHandlersRef = useRef<Record<string, () => void>>({});
  actionHandlersRef.current = {
    ...Object.fromEntries(
      (
        [
          'select',
          'pan',
          'pen',
          'pencil',
          'highlighter',
          'eraser',
          'line',
          'arrow',
          'rect',
          'ellipse',
          'text',
          'laser',
        ] as ToolId[]
      ).map((id) => [id, () => selectTool(id)]),
    ),
    ...Object.fromEntries(
      COLOR_PALETTE.map((color, index) => [
        `color.${index + 1}`,
        () => setActiveColor(color.value),
      ]),
    ),
    'width.decrease': () => stepWidth(-1),
    'width.increase': () => stepWidth(1),
    undo,
    redo,
    'file.new': newBlankDocument,
    'file.open': chooseProject,
    'file.importPdf': choosePdf,
    'file.save': saveProject,
    'file.saveAs': saveAsProject,
    'file.exportPdf': exportPdf,
    'view.prevPage': () => navigatePage(pageIndex - 1),
    'view.nextPage': () => navigatePage(pageIndex + 1),
    'view.zoomIn': () => zoomBy(1.2),
    'view.zoomOut': () => zoomBy(1 / 1.2),
    'view.fitWidth': fitWidth,
    'view.toggleMode': toggleViewMode,
    'view.togglePanel': () => setPanelOpen((current) => !current),
    'app.settings': () => setSettingsOpen(true),
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen || busy) return;
      if (isEditableTarget(event.target)) return;
      const action = findActionForShortcut(settings.shortcuts, event);
      if (action) {
        const handler = actionHandlersRef.current[action];
        if (handler) {
          event.preventDefault();
          handler();
        }
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'y'
      ) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [busy, redo, settings.shortcuts, settingsOpen]);

  if (booting) {
    return (
      <>
        <div className="boot-screen">
          <div className="boot-mark">
            <svg viewBox="0 0 32 32" width="34" height="34">
              <path
                d="M7 24.5c3.4-1 5.5-2.7 7.3-5.1l8-10.8c.9-1.2 2.6-1.5 3.8-.7 1.2.9 1.5 2.5.8 3.7l-7 11.8c-1.5 2.6-4 4.2-7 4.7l-5.9.9.4-4.5Z"
                fill="currentColor"
              />
              <circle cx="24.2" cy="8.2" r="3.2" fill="#d24d3b" />
            </svg>
          </div>
          <strong>InkNote 墨记</strong>
          <span>正在准备你的笔记…</span>
        </div>
        {isDragging && <div className="drop-overlay">松开以导入 PDF</div>}
      </>
    );
  }

  return (
    <div className="app">
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={handlePdfInput}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".inknote,application/json"
        hidden
        onChange={handleProjectInput}
      />

      {doc && currentPage ? (
        <>
          <TopBar
            title={doc.title}
            pageCount={doc.pages.length}
            pdfName={pdfName}
            filePath={filePath}
            libraryDirectory={libraryDirectory}
            libraryReady={libraryReady}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            saveState={saveState}
            lastSavedAt={lastSavedAt}
            panelOpen={panelOpen}
            onRename={renameDocument}
            onNew={newBlankDocument}
            onOpenProject={chooseProject}
            onOpenLibrary={openLibrary}
            onImportPdf={choosePdf}
            onSave={saveProject}
            onExportPdf={exportPdf}
            onUndo={undo}
            onRedo={redo}
            onOpenSettings={() => setSettingsOpen(true)}
            onTogglePanel={() => setPanelOpen((current) => !current)}
          />

          <div className="app-body">
            <ToolRail tool={tool} shortcuts={shortcuts} onSelect={selectTool} />

            <main className="workspace">
              <PageToolbar
                pageIndex={pageIndex}
                pageCount={doc.pages.length}
                zoom={zoom}
                fitMode={fitMode}
                panelOpen={panelOpen}
                viewMode={settings.viewMode}
                onPrevPage={() => navigatePage(pageIndex - 1)}
                onNextPage={() => navigatePage(pageIndex + 1)}
                onJumpPage={navigatePage}
                onAddPage={addBlankPage}
                onDeletePage={deleteCurrentPage}
                onZoomIn={() => zoomBy(1.2)}
                onZoomOut={() => zoomBy(1 / 1.2)}
                onFitWidth={fitWidth}
                onFitPage={fitPage}
                onTogglePanel={() => setPanelOpen(true)}
                onViewModeChange={(mode) => {
                  updateSettings({ viewMode: mode });
                  setFitMode('width');
                }}
              />

              <PageStage
                doc={doc}
                activePageId={currentPage.id}
                pdf={pdfDoc}
                zoom={zoom}
                activeLayer={activeLayer}
                tool={tool}
                styles={styles}
                settings={settings}
                scrollRequest={scrollRequest}
                onZoomChange={handleZoomChange}
                onActivatePage={activatePage}
                onAddAnnotation={addAnnotation}
                onUpdateAnnotation={updateAnnotation}
                onDeleteAnnotation={deleteAnnotation}
                onEraseStart={beginErase}
                onErasePath={erasePath}
                onEraseEnd={endErase}
                onViewportSize={handleViewportSize}
                onNotice={notify}
                onPointerTypeChange={handlePointerType}
              />
            </main>

            {panelOpen && (
              <aside className="side-panel">
                <BrushPanel
                  tool={tool}
                  styleTool={styleTool}
                  styles={styles}
                  shortcuts={shortcuts}
                  settings={settings}
                  lastPointerType={lastPointerType}
                  onColor={setActiveColor}
                  onWidth={setActiveWidth}
                  onOpacity={(opacity) => updateActiveStyle({ opacity })}
                  onFillColor={(fillColor) => updateActiveStyle({ fillColor })}
                  onFillStyle={(fillStyle) => updateActiveStyle({ fillStyle })}
                  onTogglePressure={() =>
                    updateSettings({ pressureEnabled: !settings.pressureEnabled })
                  }
                  onOpenSettings={() => setSettingsOpen(true)}
                  onEraserSize={(size) => updateSettings({ eraserSize: size })}
                />
                <LayersPanel
                  doc={doc}
                  activeLayerId={activeLayerId}
                  onSelectLayer={setActiveLayerId}
                  onAddLayer={addNewLayer}
                  onToggleVisibility={toggleLayerVisibility}
                  onToggleLock={toggleLayerLock}
                  onRenameLayer={renameLayer}
                  onDeleteLayer={deleteLayer}
                  onMoveLayer={handleMoveLayer}
                  onSetLayerOpacity={setLayerOpacity}
                  onClearLayer={clearLayerOnPage}
                  onShowAllLayers={showAllLayers}
                />
              </aside>
            )}
          </div>

          <footer className="status-bar">
            <div className="status-left">
              <span className={`status-dot ${settings.pressureEnabled ? 'on' : ''}`} />
              {settings.pressureEnabled ? '压感开启' : '压感关闭'}
              <span className="status-divider" />
              {lastPointerType === 'pen'
                ? '数位笔输入'
                : lastPointerType === 'touch'
                  ? '触控输入'
                  : '鼠标 / 数位板'}
              <span className="status-divider" />
              {currentPage.width.toFixed(0)} × {currentPage.height.toFixed(0)} pt
              <span className="status-divider" />第 {pageIndex + 1} 页</div>
            <div className="status-right">
              <span>{doc.layers.length} 图层</span>
              <span className="status-divider" />
              <span>激光 {settings.laserDuration / 1000}s</span>
              <span className="status-divider" />
              <button
                type="button"
                className="status-link"
                title={filePath || libraryDirectory || ''}
                onClick={openLibrary}
              >
                {filePath
                  ? `已保存：${filePath.split(/[\\/]/).pop()}`
                  : libraryReady
                    ? '打开笔记库'
                    : '选择笔记库'}
              </button>
              <span className="status-divider" />
              <span>
                {!settings.autosave
                  ? '自动保存已关闭'
                  : !libraryReady
                    ? '未选择保存位置'
                    : saveState === 'saving'
                      ? '保存中…'
                      : '自动保存'}
              </span>
            </div>
          </footer>
        </>
      ) : (
        <WelcomeScreen
          onImportPdf={choosePdf}
          onBlank={newBlankDocument}
          onOpenProject={chooseProject}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        appearance={doc?.background || { color: '#ffffff', pattern: 'plain' }}
        libraryDirectory={libraryDirectory}
        libraryReady={libraryReady}
        onClose={() => setSettingsOpen(false)}
        onChange={updateSettings}
        onAppearanceChange={updateBackground}
        onChooseLibrary={chooseLibrary}
        onOpenLibrary={openLibrary}
        onSaveAs={saveAsProject}
        onReset={resetSettings}
      />

      <LibrarySetupModal
        open={librarySetupOpen}
        suggested={
          libraryInfo?.suggested ||
          (window.inknote ? '文档\\InkNote 墨记' : '浏览器下载文件夹')
        }
        error={librarySetupError}
        onChoose={() => {
          void chooseLibrary();
        }}
        onClose={() => {
          setLibrarySetupOpen(false);
          setLibrarySetupError(null);
        }}
      />

      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            <strong>松开以导入</strong>
            <span>支持 PDF 文档和 .inknote 笔记项目</span>
          </div>
        </div>
      )}

      {busy && (
        <div className="busy-overlay">
          <div className="busy-card">
            <div className="spinner" />
            <div className="busy-copy">
              <strong>{busy.title}</strong>
              {busy.detail && <span>{busy.detail}</span>}
            </div>
            {typeof busy.progress === 'number' && (
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round(busy.progress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.tone}`} key={toast.id}>
          <span className="toast-glyph">
            {toast.tone === 'success' ? '✓' : toast.tone === 'error' ? '!' : '·'}
          </span>
          {toast.message}
        </div>
      )}
    </div>
  );
}

