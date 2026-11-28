export type DrawTool =
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'text';

export type ToolId = DrawTool | 'select' | 'pan' | 'eraser' | 'laser';

export type ShapeTool = 'line' | 'arrow' | 'rect' | 'ellipse';

export type FillStyle = 'none' | 'solid' | 'soft' | 'hatch';

export interface ShapeFill {
  color: string;
  style: FillStyle;
}

export type PaperPattern = 'plain' | 'lined' | 'grid' | 'dots';

export interface NoteBackground {
  color: string;
  pattern: PaperPattern;
}

export interface Point {
  x: number;
  y: number;
  /** Effective pressure in 0..1. Non-pressure devices are stored as 1. */
  p: number;
  /** Milliseconds since epoch, used only for diagnostics. */
  t: number;
}

export interface AnnotationBase {
  id: string;
  layerId: string;
  tool: DrawTool;
  color: string;
  width: number;
  opacity: number;
  createdAt: number;
}

export interface StrokeAnnotation extends AnnotationBase {
  kind: 'stroke';
  tool: 'pen' | 'pencil' | 'highlighter';
  points: Point[];
}

export interface ShapeAnnotation extends AnnotationBase {
  kind: 'shape';
  tool: ShapeTool;
  start: { x: number; y: number };
  end: { x: number; y: number };
  /** Optional interior fill, currently used by rectangles and ellipses. */
  fill?: ShapeFill;
}

export interface TextAnnotation extends AnnotationBase {
  kind: 'text';
  tool: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
}

export type Annotation = StrokeAnnotation | ShapeAnnotation | TextAnnotation;

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
}

export interface NotePage {
  id: string;
  width: number;
  height: number;
  /** 1-based PDF page number, or null for an inserted blank page. */
  pdfPageIndex: number | null;
  annotations: Annotation[];
}

export interface NoteDoc {
  version: 1;
  title: string;
  createdAt: number;
  updatedAt: number;
  pages: NotePage[];
  layers: Layer[];
  background: NoteBackground;
}

export interface ToolStyle {
  color: string;
  width: number;
  opacity: number;
  /** Interior fill color remembered for rectangle / ellipse tools. */
  fillColor?: string;
  /** Interior fill style remembered for rectangle / ellipse tools. */
  fillStyle?: FillStyle;
}

export type ToolStyles = Record<DrawTool, ToolStyle>;

export interface AppSettings {
  shortcuts: Record<string, string>;
  laserDuration: number;
  pressureEnabled: boolean;
  smoothing: number;
  eraserScope: 'layer' | 'visible';
  eraserSize: number;
  autosave: boolean;
  showDotGrid: boolean;
  viewMode: 'single' | 'continuous';
}

export interface ProjectPayload {
  format: 'inknote';
  version: 1;
  doc: NoteDoc;
  pdf: {
    name: string;
    dataBase64: string;
  } | null;
}

export interface OpenedPdf {
  path: string;
  name: string;
  data: Uint8Array;
}

export interface OpenedProject {
  path: string;
  json: string;
}

export interface LibraryInfo {
  directory: string | null;
  suggested: string;
  configured: boolean;
  writable: boolean;
  error?: string;
}

export interface SavedNoteResult {
  path: string;
  directory: string;
  fileName: string;
}

export interface InkNoteApi {
  isElectron: boolean;
  platform: string;
  openPdf: () => Promise<OpenedPdf | null>;
  openProject: () => Promise<OpenedProject | null>;
  saveProject: (payload: {
    json: string;
    filePath: string | null;
    suggestedName: string;
  }) => Promise<string | null>;
  exportPdf: (payload: {
    data: Uint8Array;
    filePath?: string | null;
    suggestedName: string;
  }) => Promise<string | null>;
  exportPng: (payload: {
    data: Uint8Array;
    filePath?: string | null;
    suggestedName: string;
  }) => Promise<string | null>;
  getInfo: () => Promise<{ version: string; platform: string }>;
  setTitle: (title: string) => Promise<void>;
  showInFolder: (filePath: string) => Promise<void>;
  getLibrary: () => Promise<LibraryInfo>;
  chooseLibrary: () => Promise<string | null>;
  openLibrary: () => Promise<string>;
  saveNote: (payload: {
    json: string;
    fileName: string;
    currentPath: string | null;
  }) => Promise<SavedNoteResult>;
}

declare global {
  interface Window {
    inknote?: InkNoteApi;
  }
}
