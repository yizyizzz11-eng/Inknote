import { A4_HEIGHT, A4_WIDTH, DEFAULT_BACKGROUND } from '../constants';
import type { Annotation, Layer, NoteBackground, NoteDoc, NotePage } from '../types';

export function normalizeDoc(doc: NoteDoc): NoteDoc {
  const background = normalizeBackground(doc.background);
  if (
    doc.background &&
    doc.background.color === background.color &&
    doc.background.pattern === background.pattern
  ) {
    return doc;
  }
  return { ...doc, background };
}

export function normalizeBackground(
  background: Partial<NoteBackground> | null | undefined,
): NoteBackground {
  const pattern = background?.pattern;
  const validPattern =
    pattern === 'lined' || pattern === 'grid' || pattern === 'dots' ? pattern : 'plain';
  return {
    color: background?.color || DEFAULT_BACKGROUND.color,
    pattern: validPattern,
  };
}

export function createId(prefix = 'id'): string {
  const value =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${value}`;
}

export function createLayer(name: string): Layer {
  return {
    id: createId('layer'),
    name,
    visible: true,
    locked: false,
    opacity: 1,
  };
}

export function createBlankPage(width = A4_WIDTH, height = A4_HEIGHT): NotePage {
  return {
    id: createId('page'),
    width,
    height,
    pdfPageIndex: null,
    annotations: [],
  };
}

export function createBlankDocument(title = '未命名笔记'): NoteDoc {
  const now = Date.now();
  return {
    version: 1,
    title,
    createdAt: now,
    updatedAt: now,
    layers: [createLayer('批注 1')],
    pages: [createBlankPage()],
    background: { ...DEFAULT_BACKGROUND },
  };
}

export function createDocumentFromPdf(
  title: string,
  sizes: Array<{ width: number; height: number }>,
): NoteDoc {
  const now = Date.now();
  return {
    version: 1,
    title,
    createdAt: now,
    updatedAt: now,
    layers: [createLayer('批注 1')],
    pages: sizes.map((size, index) => ({
      id: createId('page'),
      width: size.width,
      height: size.height,
      pdfPageIndex: index + 1,
      annotations: [],
    })),
    background: { ...DEFAULT_BACKGROUND },
  };
}

export function touchDoc(doc: NoteDoc): NoteDoc {
  return { ...doc, updatedAt: Date.now() };
}

export function updatePage(
  doc: NoteDoc,
  pageId: string,
  updater: (page: NotePage) => NotePage,
): NoteDoc {
  let changed = false;
  const pages = doc.pages.map((page) => {
    if (page.id !== pageId) return page;
    const next = updater(page);
    if (next !== page) changed = true;
    return next;
  });
  return changed ? touchDoc({ ...doc, pages }) : doc;
}

export function updateLayer(
  doc: NoteDoc,
  layerId: string,
  updater: (layer: Layer) => Layer,
): NoteDoc {
  let changed = false;
  const layers = doc.layers.map((layer) => {
    if (layer.id !== layerId) return layer;
    const next = updater(layer);
    if (next !== layer) changed = true;
    return next;
  });
  return changed ? touchDoc({ ...doc, layers }) : doc;
}

export function addLayer(doc: NoteDoc, name?: string): { doc: NoteDoc; layer: Layer } {
  const layer = createLayer(name || `图层 ${doc.layers.length + 1}`);
  return {
    doc: touchDoc({ ...doc, layers: [...doc.layers, layer] }),
    layer,
  };
}

export function nextLayerName(doc: NoteDoc): string {
  let index = doc.layers.length + 1;
  const names = new Set(doc.layers.map((layer) => layer.name));
  while (names.has(`图层 ${index}`)) index += 1;
  return `图层 ${index}`;
}

export function moveLayer(doc: NoteDoc, layerId: string, delta: -1 | 1): NoteDoc {
  const index = doc.layers.findIndex((layer) => layer.id === layerId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= doc.layers.length) return doc;
  const layers = [...doc.layers];
  const [layer] = layers.splice(index, 1);
  layers.splice(target, 0, layer);
  return touchDoc({ ...doc, layers });
}

export function layerAnnotationCount(doc: NoteDoc, layerId: string): number {
  let count = 0;
  for (const page of doc.pages) {
    for (const annotation of page.annotations) {
      if (annotation.layerId === layerId) count += 1;
    }
  }
  return count;
}

export function pageAnnotationCount(page: NotePage): number {
  return page.annotations.length;
}

export function allAnnotations(doc: NoteDoc): Annotation[] {
  return doc.pages.flatMap((page) => page.annotations);
}

export function insertBlankPage(
  doc: NoteDoc,
  afterIndex: number,
  width = A4_WIDTH,
  height = A4_HEIGHT,
): { doc: NoteDoc; page: NotePage } {
  const page = createBlankPage(width, height);
  const pages = [...doc.pages];
  pages.splice(Math.max(0, Math.min(afterIndex + 1, pages.length)), 0, page);
  return { doc: touchDoc({ ...doc, pages }), page };
}

export function removePage(doc: NoteDoc, pageId: string): NoteDoc {
  if (doc.pages.length <= 1) return doc;
  return touchDoc({ ...doc, pages: doc.pages.filter((page) => page.id !== pageId) });
}
