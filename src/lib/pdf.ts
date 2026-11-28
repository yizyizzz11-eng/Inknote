import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const pdfAssetBase = new URL('pdfjs/', document.baseURI).href;

export type { PDFDocumentProxy, PDFPageProxy };

export async function loadPdfDocument(data: Uint8Array): Promise<PDFDocumentProxy> {
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(data),
    cMapUrl: `${pdfAssetBase}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${pdfAssetBase}standard_fonts/`,
    wasmUrl: `${pdfAssetBase}wasm/`,
    iccUrl: `${pdfAssetBase}iccs/`,
  });
  return task.promise;
}

export async function destroyPdfDocument(pdf: PDFDocumentProxy | null): Promise<void> {
  if (!pdf) return;
  try {
    await pdf.loadingTask.destroy();
  } catch {
    // Worker is already gone.
  }
}

export async function readPdfPageSizes(
  pdf: PDFDocumentProxy,
): Promise<Array<{ width: number; height: number }>> {
  const sizes: Array<{ width: number; height: number }> = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const page = await pdf.getPage(index);
    const viewport = page.getViewport({ scale: 1 });
    sizes.push({ width: viewport.width, height: viewport.height });
  }
  return sizes;
}

export async function renderPdfPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
  transparent = false,
  signal?: { cancelled: boolean },
  onTask?: (task: RenderTask) => void,
): Promise<{ task: RenderTask; cancelled: boolean }> {
  const page = await pdf.getPage(pageNumber);
  if (signal?.cancelled) {
    return { task: null as unknown as RenderTask, cancelled: true };
  }
  const viewport = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: transparent });
  if (!ctx) throw new Error('无法创建 Canvas 上下文');
  ctx.save();
  if (transparent) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.restore();

  const task = page.render({
    canvasContext: ctx,
    canvas,
    viewport,
    intent: 'display',
  });
  onTask?.(task);

  try {
    await task.promise;
    return { task, cancelled: false };
  } catch (error) {
    if ((error as { name?: string }).name === 'RenderingCancelledException') {
      return { task, cancelled: true };
    }
    throw error;
  }
}

export async function renderPdfPageToDataUrl(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('无法创建 Canvas 上下文');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}
