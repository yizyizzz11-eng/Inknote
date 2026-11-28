import type { NoteDoc, ProjectPayload } from '../types';
import { normalizeDoc } from './model';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, Math.min(index + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function serializeProject(
  doc: NoteDoc,
  pdfBytes: Uint8Array | null,
  pdfName: string | null,
  cachedPdfBase64?: string | null,
): string {
  const payload: ProjectPayload = {
    format: 'inknote',
    version: 1,
    doc,
    pdf:
      pdfBytes && pdfName
        ? {
            name: pdfName,
            dataBase64: cachedPdfBase64 || bytesToBase64(pdfBytes),
          }
        : null,
  };
  return JSON.stringify(payload);
}

function isNoteDoc(value: unknown): value is NoteDoc {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<NoteDoc>;
  return (
    candidate.version === 1 &&
    typeof candidate.title === 'string' &&
    Array.isArray(candidate.pages) &&
    candidate.pages.length > 0 &&
    Array.isArray(candidate.layers) &&
    candidate.layers.length > 0
  );
}

export function parseProject(json: string): {
  doc: NoteDoc;
  pdfBytes: Uint8Array | null;
  pdfName: string | null;
} {
  const raw = JSON.parse(json) as Partial<ProjectPayload>;
  if (raw.format !== 'inknote' || !isNoteDoc(raw.doc)) {
    throw new Error('不是有效的 InkNote 项目文件');
  }
  const doc = normalizeDoc(raw.doc);
  for (const page of doc.pages) {
    if (
      typeof page.id !== 'string' ||
      typeof page.width !== 'number' ||
      typeof page.height !== 'number' ||
      !Array.isArray(page.annotations)
    ) {
      throw new Error('项目页面数据已损坏');
    }
  }
  const pdfBytes = raw.pdf?.dataBase64 ? base64ToBytes(raw.pdf.dataBase64) : null;
  return {
    doc,
    pdfBytes,
    pdfName: raw.pdf?.name || null,
  };
}

export function fileSafeTitle(title: string): string {
  return (
    title
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90) || 'InkNote 笔记'
  );
}
