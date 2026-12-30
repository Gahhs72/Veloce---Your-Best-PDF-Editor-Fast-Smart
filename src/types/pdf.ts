export type EditorTool =
  | 'select'
  | 'text'
  | 'highlight'
  | 'draw'
  | 'rect'
  | 'circle'
  | 'line'
  | 'arrow'
  | 'image'
  | 'signature'
  | 'redact';

export type HighlightMode = 'square' | 'rounded' | 'freehand';

export type PdfFontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';

export interface BaseAnnotationMeta {
  id: string;
  pageIndex: number;
  name?: string;
  /** Clockwise rotation in degrees around the object's center */
  rotation?: number;
  locked?: boolean;
  hidden?: boolean;
  groupId?: string;
}

export interface TextAnnotation extends BaseAnnotationMeta {
  kind: 'text';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily: PdfFontFamily;
  color: string;
  bold: boolean;
  italic: boolean;
  /** When true, text scales visually to fit inside the resized box */
  fitToBox?: boolean;
}

export interface BoxAnnotation extends BaseAnnotationMeta {
  kind: 'highlight' | 'rect' | 'circle' | 'redact';
  shape?: 'square' | 'rounded';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
  strokeWidth: number;
  fillOpacity: number;
}

export interface HighlightDotAnnotation extends BaseAnnotationMeta {
  kind: 'highlight_dot';
  cx: number;
  cy: number;
  /** Radius normalized relative to page width */
  radius: number;
  color: string;
  opacity: number;
}

export interface HighlightStrokeAnnotation extends BaseAnnotationMeta {
  kind: 'highlight_stroke';
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  opacity: number;
  straightened: boolean;
}

export interface LineAnnotation extends BaseAnnotationMeta {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
}

export interface ArrowAnnotation extends BaseAnnotationMeta {
  kind: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
}

export interface DrawAnnotation extends BaseAnnotationMeta {
  kind: 'draw';
  points: Array<{ x: number; y: number }>;
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface SignatureAnnotation extends BaseAnnotationMeta {
  kind: 'signature';
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  label: string;
}

export interface ImageAnnotation extends BaseAnnotationMeta {
  kind: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  label: string;
  opacity: number;
  aspectRatio?: number;
}

export type PdfAnnotation =
  | TextAnnotation
  | BoxAnnotation
  | HighlightDotAnnotation
  | HighlightStrokeAnnotation
  | LineAnnotation
  | ArrowAnnotation
  | DrawAnnotation
  | SignatureAnnotation
  | ImageAnnotation;

export interface PdfPageMeta {
  pageIndex: number;
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  rotation: number;
  thumbnailUrl?: string;
}

export interface ToolStyleSettings {
  color: string;
  highlightColor: string;
  highlightMode: HighlightMode;
  highlightStrokeWidth: number;
  fontSize: number;
  fontFamily: PdfFontFamily;
  strokeWidth: number;
  opacity: number;
}

export interface EditorToast {
  id: string;
  title: string;
  message: string;
  kind: 'info' | 'success' | 'warning';
  createdAtMs: number;
}

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
  createdAtMs: number;
}
