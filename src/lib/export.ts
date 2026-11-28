import { PDFDocument } from 'pdf-lib';
import type { Layer, NoteBackground, NoteDoc, NotePage } from '../types';
import type { PDFDocumentProxy } from './pdf';
import { renderPdfPageToCanvas } from './pdf';
import { drawPaperBackground } from './paper';
import { renderPageAnnotations } from './render';

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('无法生成页面图像');
  return new Uint8Array(await blob.arrayBuffer());
}

export async function composePageCanvas(
  page: NotePage,
  pdf: PDFDocumentProxy | null,
  layers: Layer[],
  scale: number,
  background: NoteBackground,
): Promise<HTMLCanvasElement> {
  const width = Math.max(1, Math.round(page.width * scale));
  const height = Math.max(1, Math.round(page.height * scale));
  const target = document.createElement('canvas');
  target.width = width;
  target.height = height;
  const ctx = target.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('无法创建导出画布');
  ctx.save();
  ctx.scale(scale, scale);
  drawPaperBackground(ctx, page.width, page.height, background);
  ctx.restore();

  if (pdf && page.pdfPageIndex) {
    const pdfCanvas = document.createElement('canvas');
    await renderPdfPageToCanvas(
      pdf,
      page.pdfPageIndex,
      pdfCanvas,
      scale,
      true,
    );
    ctx.drawImage(pdfCanvas, 0, 0, width, height);
  }

  const inkCanvas = document.createElement('canvas');
  inkCanvas.width = width;
  inkCanvas.height = height;
  const actualScale = width / page.width;
  renderPageAnnotations(inkCanvas, page, layers, actualScale);
  ctx.drawImage(inkCanvas, 0, 0);
  return target;
}

export async function exportPdfBytes(
  doc: NoteDoc,
  pdf: PDFDocumentProxy | null,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const output = await PDFDocument.create();
  output.setTitle(doc.title);
  output.setCreator('InkNote 墨记');
  output.setProducer('InkNote 墨记');
  output.setCreationDate(new Date());

  for (let index = 0; index < doc.pages.length; index += 1) {
    const page = doc.pages[index];
    const canvas = await composePageCanvas(page, pdf, doc.layers, 2, doc.background);
    const pngBytes = await canvasToPngBytes(canvas);
    const image = await output.embedPng(pngBytes);
    const outputPage = output.addPage([page.width, page.height]);
    outputPage.drawImage(image, {
      x: 0,
      y: 0,
      width: page.width,
      height: page.height,
    });
    onProgress?.(index + 1, doc.pages.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return new Uint8Array(await output.save());
}

export async function exportPagePng(
  page: NotePage,
  pdf: PDFDocumentProxy | null,
  layers: Layer[],
  background: NoteBackground,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const canvas = await composePageCanvas(page, pdf, layers, 2.5, background);
  return {
    bytes: await canvasToPngBytes(canvas),
    width: canvas.width,
    height: canvas.height,
  };
}
