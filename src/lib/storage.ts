import { openDB } from 'idb';
import { normalizeDoc } from './model';
import type { NoteDoc } from '../types';

const DB_NAME = 'inknote-local';
const DB_VERSION = 1;
const STORE = 'session';

interface SessionRecord {
  id: 'last';
  doc: NoteDoc;
  filePath: string | null;
  pdfName: string | null;
  savedAt: number;
}

interface PdfRecord {
  id: 'pdf';
  data: Uint8Array;
  name: string;
}

const dbPromise = openDB(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
  },
});

export async function saveSessionDoc(
  doc: NoteDoc,
  filePath: string | null,
  pdfName: string | null,
): Promise<void> {
  const db = await dbPromise;
  const record: SessionRecord = {
    id: 'last',
    doc,
    filePath,
    pdfName,
    savedAt: Date.now(),
  };
  await db.put(STORE, record);
}

export async function saveSessionPdf(data: Uint8Array | null, name: string | null): Promise<void> {
  const db = await dbPromise;
  if (!data) {
    await db.delete(STORE, 'pdf');
    return;
  }
  const record: PdfRecord = { id: 'pdf', data, name: name || 'document.pdf' };
  await db.put(STORE, record);
}

export async function loadSession(): Promise<{
  doc: NoteDoc;
  pdfBytes: Uint8Array | null;
  pdfName: string | null;
  filePath: string | null;
  savedAt: number;
} | null> {
  const db = await dbPromise;
  const record = (await db.get(STORE, 'last')) as SessionRecord | undefined;
  if (!record || !record.doc) return null;
  const pdfRecord = (await db.get(STORE, 'pdf')) as PdfRecord | undefined;
  return {
    doc: normalizeDoc(record.doc),
    pdfBytes: pdfRecord?.data ? new Uint8Array(pdfRecord.data) : null,
    pdfName: record.pdfName || pdfRecord?.name || null,
    filePath: record.filePath || null,
    savedAt: record.savedAt,
  };
}

export async function clearSession(): Promise<void> {
  const db = await dbPromise;
  await db.clear(STORE);
}
