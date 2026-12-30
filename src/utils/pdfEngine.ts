import {
  BlendMode,
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
} from 'pdf-lib';
import type { PdfAnnotation, PdfFontFamily } from '../types/pdf';
import {
  computeEffectiveTextFontSize,
  getAnnotationBounds,
  rotatePointAround,
} from './objectTransform';

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.trim().replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 0.08, g: 0.09, b: 0.12 };
  }
  const num = parseInt(expanded, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

export function normalizedRectToPdf(
  rect: { x: number; y: number; width: number; height: number },
  pageWidth: number,
  pageHeight: number
): { x: number; y: number; width: number; height: number } {
  const width = Math.max(1, rect.width * pageWidth);
  const height = Math.max(1, rect.height * pageHeight);
  const x = rect.x * pageWidth;
  const y = pageHeight - (rect.y + rect.height) * pageHeight;
  return { x, y, width, height };
}

export function normalizedPointToPdf(
  pt: { x: number; y: number },
  pageWidth: number,
  pageHeight: number
): { x: number; y: number } {
  return {
    x: pt.x * pageWidth,
    y: pageHeight - pt.y * pageHeight,
  };
}

export type FreehandHighlightClassification =
  | { outcome: 'dot'; cx: number; cy: number }
  | {
      outcome: 'line';
      start: { x: number; y: number };
      end: { x: number; y: number };
    }
  | {
      outcome: 'curve';
      points: Array<{ x: number; y: number }>;
    };

/**
 * Classifies a freehand highlight stroke into:
 * - 'dot': tap or tiny region -> becomes a crisp scalable circular dot
 * - 'line': linear or slightly wobbly ray/line -> auto-straightens cleanly (and snaps near-0°/90°)
 * - 'curve': curved/multi-stroke freehand -> smoothed gently
 */
export function classifyAndRefineFreehandHighlight(
  rawPoints: Array<{ x: number; y: number }>,
  pageAspect = 1.414
): FreehandHighlightClassification {
  if (rawPoints.length === 0) {
    return { outcome: 'dot', cx: 0.5, cy: 0.5 };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  let pathLen = 0;

  for (let i = 0; i < rawPoints.length; i++) {
    const p = rawPoints[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    sumX += p.x;
    sumY += p.y;
    if (i > 0) {
      const prev = rawPoints[i - 1];
      pathLen += Math.hypot(p.x - prev.x, (p.y - prev.y) * pageAspect);
    }
  }

  const bboxDiag = Math.hypot(maxX - minX, (maxY - minY) * pageAspect);
  const start = rawPoints[0];
  const end = rawPoints[rawPoints.length - 1];
  const chordDx = end.x - start.x;
  const chordDy = (end.y - start.y) * pageAspect;
  const chordLen = Math.hypot(chordDx, chordDy);

  // 1. Dot detection: single tap or very small cluster
  if (rawPoints.length <= 2 && bboxDiag < 0.018) {
    return {
      outcome: 'dot',
      cx: clamp01(sumX / rawPoints.length),
      cy: clamp01(sumY / rawPoints.length),
    };
  }
  if (bboxDiag < 0.018 || (pathLen < 0.025 && chordLen < 0.018)) {
    return {
      outcome: 'dot',
      cx: clamp01((minX + maxX) / 2),
      cy: clamp01((minY + maxY) / 2),
    };
  }

  // 2. Straight line / ray detection
  if (chordLen >= 0.02) {
    let maxPerp = 0;
    for (let i = 1; i < rawPoints.length - 1; i++) {
      const p = rawPoints[i];
      const px = p.x - start.x;
      const py = (p.y - start.y) * pageAspect;
      // Perpendicular distance from point to segment [start, end]
      const cross = Math.abs(px * chordDy - py * chordDx);
      const dist = cross / chordLen;
      if (dist > maxPerp) maxPerp = dist;
    }

    const straightRatio = maxPerp / chordLen;
    const detourRatio = pathLen / chordLen;

    if (straightRatio <= 0.16 && detourRatio <= 1.28) {
      let nextEnd = { ...end };
      const absDx = Math.abs(chordDx);
      const absDy = Math.abs(chordDy);
      const snapTan = Math.tan((4.5 * Math.PI) / 180);
      if (absDx > 0 && absDy / absDx <= snapTan) {
        nextEnd = { x: end.x, y: start.y };
      } else if (absDy > 0 && absDx / absDy <= snapTan) {
        nextEnd = { x: start.x, y: end.y };
      }
      return {
        outcome: 'line',
        start: { x: clamp01(start.x), y: clamp01(start.y) },
        end: { x: clamp01(nextEnd.x), y: clamp01(nextEnd.y) },
      };
    }
  }

  // 3. Smooth intentional freehand curves gently
  if (rawPoints.length <= 3) {
    return { outcome: 'curve', points: rawPoints };
  }
  const smoothed: Array<{ x: number; y: number }> = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length - 1; i++) {
    const prev = rawPoints[i - 1];
    const cur = rawPoints[i];
    const next = rawPoints[i + 1];
    smoothed.push({
      x: clamp01(prev.x * 0.25 + cur.x * 0.5 + next.x * 0.25),
      y: clamp01(prev.y * 0.25 + cur.y * 0.5 + next.y * 0.25),
    });
  }
  smoothed.push(rawPoints[rawPoints.length - 1]);
  return { outcome: 'curve', points: smoothed };
}

export function moveAnnotationByDelta(
  ann: PdfAnnotation,
  dx: number,
  dy: number
): PdfAnnotation {
  if (ann.kind === 'highlight_dot') {
    const nextCx = Math.max(ann.radius, Math.min(1 - ann.radius, ann.cx + dx));
    const nextCy = Math.max(ann.radius, Math.min(1 - ann.radius, ann.cy + dy));
    return {
      ...ann,
      cx: nextCx,
      cy: nextCy,
    };
  }

  if (ann.kind === 'line' || ann.kind === 'arrow') {
    const minX = Math.min(ann.x1, ann.x2);
    const maxX = Math.max(ann.x1, ann.x2);
    const minY = Math.min(ann.y1, ann.y2);
    const maxY = Math.max(ann.y1, ann.y2);
    const clampedDx = Math.max(-minX, Math.min(1 - maxX, dx));
    const clampedDy = Math.max(-minY, Math.min(1 - maxY, dy));
    return {
      ...ann,
      x1: ann.x1 + clampedDx,
      y1: ann.y1 + clampedDy,
      x2: ann.x2 + clampedDx,
      y2: ann.y2 + clampedDy,
    };
  }

  if (ann.kind === 'draw' || ann.kind === 'highlight_stroke') {
    if (ann.points.length === 0) return ann;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of ann.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const clampedDx = Math.max(-minX, Math.min(1 - maxX, dx));
    const clampedDy = Math.max(-minY, Math.min(1 - maxY, dy));
    return {
      ...ann,
      points: ann.points.map((p) => ({
        x: p.x + clampedDx,
        y: p.y + clampedDy,
      })),
    };
  }

  const nextX = Math.max(0, Math.min(1 - ann.width, ann.x + dx));
  const nextY = Math.max(0, Math.min(1 - ann.height, ann.y + dy));
  return {
    ...ann,
    x: nextX,
    y: nextY,
  };
}

export function resizeBoxFromTopRight(
  origin: { x: number; y: number; width: number; height: number },
  pointerPt: { x: number; y: number },
  minW = 0.035,
  minH = 0.02
): { x: number; y: number; width: number; height: number } {
  const bottom = clamp01(origin.y + origin.height);
  const safeX = Math.max(0, Math.min(1 - minW, origin.x));
  const right = Math.max(safeX + minW, Math.min(1, clamp01(pointerPt.x)));
  const top = Math.max(0, Math.min(bottom - minH, clamp01(pointerPt.y)));
  return {
    x: safeX,
    y: top,
    width: right - safeX,
    height: bottom - top,
  };
}

export type PageRemapAction =
  | { type: 'delete'; index: number }
  | { type: 'duplicate'; index: number }
  | { type: 'insertAfter'; index: number }
  | { type: 'move'; fromIndex: number; toIndex: number };

export function remapAnnotationsAfterPageAction(
  annotations: PdfAnnotation[],
  action: PageRemapAction
): PdfAnnotation[] {
  if (action.type === 'delete') {
    return annotations
      .filter((a) => a.pageIndex !== action.index)
      .map((a) =>
        a.pageIndex > action.index ? { ...a, pageIndex: a.pageIndex - 1 } : a
      );
  }

  if (action.type === 'duplicate') {
    const shifted = annotations.map((a) =>
      a.pageIndex > action.index ? { ...a, pageIndex: a.pageIndex + 1 } : a
    );
    const cloned = annotations
      .filter((a) => a.pageIndex === action.index)
      .map((a, idx) => ({
        ...a,
        id: `${a.id}-dup-${idx}-${Date.now()}`,
        pageIndex: action.index + 1,
      }));
    return [...shifted, ...cloned];
  }

  if (action.type === 'insertAfter') {
    return annotations.map((a) =>
      a.pageIndex > action.index ? { ...a, pageIndex: a.pageIndex + 1 } : a
    );
  }

  // move
  const { fromIndex, toIndex } = action;
  if (fromIndex === toIndex) return annotations;
  return annotations.map((a) => {
    if (a.pageIndex === fromIndex) {
      return { ...a, pageIndex: toIndex };
    }
    if (fromIndex < toIndex && a.pageIndex > fromIndex && a.pageIndex <= toIndex) {
      return { ...a, pageIndex: a.pageIndex - 1 };
    }
    if (fromIndex > toIndex && a.pageIndex >= toIndex && a.pageIndex < fromIndex) {
      return { ...a, pageIndex: a.pageIndex + 1 };
    }
    return a;
  });
}

export function getAnnotationSummary(ann: PdfAnnotation): string {
  if (ann.name && ann.name.trim()) {
    return ann.name.trim();
  }
  switch (ann.kind) {
    case 'text':
      return ann.text.trim() || 'Testo';
    case 'highlight':
      return ann.shape === 'rounded'
        ? 'Evidenziazione arrotondata'
        : 'Evidenziazione';
    case 'highlight_dot':
      return 'Punto colorato';
    case 'highlight_stroke':
      return ann.straightened
        ? 'Linea evidenziata'
        : 'Evidenziazione libera';
    case 'rect':
      return 'Rettangolo';
    case 'circle':
      return 'Ellisse';
    case 'line':
      return 'Linea';
    case 'arrow':
      return 'Freccia';
    case 'draw':
      return 'Disegno';
    case 'signature':
      return ann.label || 'Firma';
    case 'image':
      return ann.label || 'Immagine';
    case 'redact':
      return 'Area coperta';
  }
}

export function formatTimeShort(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildRoundedRectSvgPath(width: number, height: number, r: number): string {
  const rad = Math.max(0, Math.min(r, width / 2, height / 2));
  if (rad <= 0.5) {
    return `M 0 0 L ${width.toFixed(2)} 0 L ${width.toFixed(2)} ${height.toFixed(2)} L 0 ${height.toFixed(2)} Z`;
  }
  return [
    `M ${rad.toFixed(2)} 0`,
    `L ${(width - rad).toFixed(2)} 0`,
    `Q ${width.toFixed(2)} 0 ${width.toFixed(2)} ${rad.toFixed(2)}`,
    `L ${width.toFixed(2)} ${(height - rad).toFixed(2)}`,
    `Q ${width.toFixed(2)} ${height.toFixed(2)} ${(width - rad).toFixed(2)} ${height.toFixed(2)}`,
    `L ${rad.toFixed(2)} ${height.toFixed(2)}`,
    `Q 0 ${height.toFixed(2)} 0 ${(height - rad).toFixed(2)}`,
    `L 0 ${rad.toFixed(2)}`,
    `Q 0 0 ${rad.toFixed(2)} 0`,
    'Z',
  ].join(' ');
}

export async function createStarterPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  // Page 1: Editorial Brief / Agreement
  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawRectangle({
    x: 44,
    y: 730,
    width: 507,
    height: 68,
    color: rgb(0.95, 0.97, 1),
    borderColor: rgb(0.78, 0.86, 0.98),
    borderWidth: 1,
  });
  p1.drawText('VELOCE · DOCUMENTO DI ESEMPIO', {
    x: 64,
    y: 774,
    size: 10,
    font: fontBold,
    color: rgb(0.0, 0.45, 0.95),
  });
  p1.drawText('Proposta Operativa & Revisione', {
    x: 64,
    y: 748,
    size: 20,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.18),
  });

  const p1Lines = [
    'Benvenuto nel tuo editor PDF.',
    'Puoi modificare direttamente questo documento di esempio oppure caricare',
    'qualsiasi file PDF dal tuo dispositivo con il pulsante "Apri PDF".',
    '',
    'Strumenti disponibili nella barra in basso:',
    '  1. Testo libero con scelta di carattere, dimensione, stile e colore.',
    '  2. Evidenziatore quadrato, rotondo o a mano libera con tutti i colori.',
    '  3. Disegno a mano libera fluido e forme geometriche ridimensionabili.',
    '  4. Firma disegnata al volo, scritta o caricata come immagine.',
    '  5. Oscuramento per coprire dati riservati prima di salvare.',
  ];
  let yCursor = 682;
  for (const line of p1Lines) {
    if (line.length > 0) {
      p1.drawText(line, {
        x: 56,
        y: yCursor,
        size: 11.5,
        font: line.startsWith('Strumenti') ? fontBold : fontRegular,
        color: rgb(0.16, 0.2, 0.28),
      });
    }
    yCursor -= 22;
  }

  p1.drawRectangle({
    x: 56,
    y: 340,
    width: 483,
    height: 92,
    color: rgb(0.98, 0.98, 0.99),
    borderColor: rgb(0.86, 0.89, 0.93),
    borderWidth: 1,
  });
  p1.drawText('Riquadro di Prova', {
    x: 72,
    y: 406,
    size: 12,
    font: fontBold,
    color: rgb(0.1, 0.14, 0.22),
  });
  p1.drawText(
    'Prova lo strumento Evidenzia su questo testo oppure aggiungi una nota',
    { x: 72, y: 384, size: 10.5, font: fontRegular, color: rgb(0.25, 0.3, 0.38) }
  );
  p1.drawText(
    'a margine. Puoi spostare e ridimensionare ogni elemento in qualsiasi momento.',
    { x: 72, y: 366, size: 10.5, font: fontRegular, color: rgb(0.25, 0.3, 0.38) }
  );
  p1.drawText('Pagina 1 di 3', {
    x: 56,
    y: 44,
    size: 9.5,
    font: fontItalic,
    color: rgb(0.45, 0.5, 0.58),
  });

  // Page 2: Milestones & Notes table
  const p2 = doc.addPage([595.28, 841.89]);
  p2.drawText('02. Riepilogo Attivita & Controllo Pagine', {
    x: 56,
    y: 774,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.18),
  });
  p2.drawLine({
    start: { x: 56, y: 758 },
    end: { x: 539, y: 758 },
    thickness: 1.2,
    color: rgb(0.82, 0.86, 0.92),
  });

  const rows = [
    ['Fase', 'Descrizione', 'Stato'],
    ['01', 'Revisione testo e clausole principali', 'Pronto'],
    ['02', 'Evidenziazione punti chiave e annotazioni', 'In corso'],
    ['03', 'Rotazione, riordino o unione allegati PDF', 'Disponibile'],
    ['04', 'Apposizione firma autografa ed esportazione', 'In attesa'],
  ];
  let tableY = 708;
  rows.forEach((row, idx) => {
    if (idx === 0) {
      p2.drawRectangle({
        x: 56,
        y: tableY - 8,
        width: 483,
        height: 26,
        color: rgb(0.93, 0.95, 0.99),
      });
    } else {
      p2.drawLine({
        start: { x: 56, y: tableY - 10 },
        end: { x: 539, y: tableY - 10 },
        thickness: 0.6,
        color: rgb(0.88, 0.9, 0.94),
      });
    }
    const f = idx === 0 ? fontBold : fontRegular;
    p2.drawText(row[0], { x: 68, y: tableY, size: 10.5, font: f, color: rgb(0.15, 0.2, 0.28) });
    p2.drawText(row[1], { x: 138, y: tableY, size: 10.5, font: f, color: rgb(0.15, 0.2, 0.28) });
    p2.drawText(row[2], { x: 452, y: tableY, size: 10.5, font: f, color: rgb(0.0, 0.44, 0.88) });
    tableY -= 32;
  });
  p2.drawText('Pagina 2 di 3', {
    x: 56,
    y: 44,
    size: 9.5,
    font: fontItalic,
    color: rgb(0.45, 0.5, 0.58),
  });

  // Page 3: Signature & Approval
  const p3 = doc.addPage([595.28, 841.89]);
  p3.drawText('03. Approvazione & Firma Finale', {
    x: 56,
    y: 774,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.11, 0.18),
  });
  p3.drawText(
    'Usa lo strumento "Firma" nella barra degli strumenti per disegnare la tua firma',
    { x: 56, y: 730, size: 11, font: fontRegular, color: rgb(0.22, 0.27, 0.35) }
  );
  p3.drawText('e applicarla direttamente nel riquadro sottostante.', {
    x: 56,
    y: 712,
    size: 11,
    font: fontRegular,
    color: rgb(0.22, 0.27, 0.35),
  });

  p3.drawRectangle({
    x: 56,
    y: 500,
    width: 280,
    height: 110,
    borderColor: rgb(0.68, 0.75, 0.85),
    borderWidth: 1.2,
    color: rgb(0.985, 0.99, 1),
  });
  p3.drawText('Spazio Firma Autorizzata', {
    x: 70,
    y: 590,
    size: 9.5,
    font: fontBold,
    color: rgb(0.42, 0.49, 0.58),
  });
  p3.drawLine({
    start: { x: 74, y: 526 },
    end: { x: 318, y: 526 },
    thickness: 0.8,
    color: rgb(0.75, 0.8, 0.88),
  });
  p3.drawText('Pagina 3 di 3', {
    x: 56,
    y: 44,
    size: 9.5,
    font: fontItalic,
    color: rgb(0.45, 0.5, 0.58),
  });

  return doc.save();
}

export async function createBlankPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  return doc.save();
}

export async function rotatePdfPage(
  bytes: Uint8Array,
  pageIndex: number,
  deltaDeg: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(pageIndex);
  const current = page.getRotation().angle;
  const next = (((current + deltaDeg) % 360) + 360) % 360;
  page.setRotation(degrees(next));
  return doc.save();
}

export async function deletePdfPage(
  bytes: Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  if (doc.getPageCount() <= 1) {
    throw new Error('Il documento deve contenere almeno una pagina.');
  }
  doc.removePage(pageIndex);
  return doc.save();
}

export async function duplicatePdfPage(
  bytes: Uint8Array,
  pageIndex: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const [copied] = await doc.copyPages(doc, [pageIndex]);
  doc.insertPage(pageIndex + 1, copied);
  return doc.save();
}

export async function insertBlankPdfPage(
  bytes: Uint8Array,
  afterIndex: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const refPage = doc.getPage(Math.max(0, Math.min(afterIndex, doc.getPageCount() - 1)));
  const { width, height } = refPage.getSize();
  doc.insertPage(afterIndex + 1, [width, height]);
  return doc.save();
}

export async function movePdfPage(
  bytes: Uint8Array,
  fromIndex: number,
  toIndex: number
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(bytes);
  const count = srcDoc.getPageCount();
  if (
    fromIndex < 0 ||
    fromIndex >= count ||
    toIndex < 0 ||
    toIndex >= count ||
    fromIndex === toIndex
  ) {
    return bytes;
  }
  const order = Array.from({ length: count }, (_, i) => i);
  const [removed] = order.splice(fromIndex, 1);
  order.splice(toIndex, 0, removed);

  const outDoc = await PDFDocument.create();
  const copiedPages = await outDoc.copyPages(srcDoc, order);
  for (const p of copiedPages) {
    outDoc.addPage(p);
  }
  return outDoc.save();
}

export async function mergePdfBytes(
  baseBytes: Uint8Array,
  extraBytes: Uint8Array
): Promise<{ bytes: Uint8Array; addedCount: number }> {
  const baseDoc = await PDFDocument.load(baseBytes);
  const extraDoc = await PDFDocument.load(extraBytes);
  const indices = extraDoc.getPageIndices();
  const copied = await baseDoc.copyPages(extraDoc, indices);
  for (const p of copied) {
    baseDoc.addPage(p);
  }
  return {
    bytes: await baseDoc.save(),
    addedCount: copied.length,
  };
}

async function resolvePdfFont(
  doc: PDFDocument,
  cache: Map<string, PDFFont>,
  family: PdfFontFamily,
  bold: boolean,
  italic: boolean
): Promise<PDFFont> {
  const key = `${family}-${bold ? 'B' : ''}-${italic ? 'I' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let fontName = StandardFonts.Helvetica;
  if (family === 'Helvetica') {
    if (bold && italic) fontName = StandardFonts.HelveticaBoldOblique;
    else if (bold) fontName = StandardFonts.HelveticaBold;
    else if (italic) fontName = StandardFonts.HelveticaOblique;
    else fontName = StandardFonts.Helvetica;
  } else if (family === 'TimesRoman') {
    if (bold && italic) fontName = StandardFonts.TimesRomanBoldItalic;
    else if (bold) fontName = StandardFonts.TimesRomanBold;
    else if (italic) fontName = StandardFonts.TimesRomanItalic;
    else fontName = StandardFonts.TimesRoman;
  } else if (family === 'Courier') {
    if (bold && italic) fontName = StandardFonts.CourierBoldOblique;
    else if (bold) fontName = StandardFonts.CourierBold;
    else if (italic) fontName = StandardFonts.CourierOblique;
    else fontName = StandardFonts.Courier;
  }

  const font = await doc.embedFont(fontName);
  cache.set(key, font);
  return font;
}

function rotatedBoxOrigin(
  cx: number,
  cy: number,
  offsetX: number,
  offsetY: number,
  cwDeg: number
): { x: number; y: number; pdfAngleDeg: number } {
  if (!cwDeg || Math.abs(cwDeg) < 0.01) {
    return { x: cx + offsetX, y: cy + offsetY, pdfAngleDeg: 0 };
  }
  const pdfAngleDeg = -cwDeg;
  const rad = (pdfAngleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cx + offsetX * cos - offsetY * sin,
    y: cy + offsetX * sin + offsetY * cos,
    pdfAngleDeg,
  };
}

export async function exportAnnotatedPdf(
  bytes: Uint8Array,
  annotations: PdfAnnotation[],
  options?: { addPageNumbers?: boolean }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const fontCache = new Map<string, PDFFont>();

  for (const ann of annotations) {
    if (ann.hidden) continue;
    const page = pages[ann.pageIndex];
    if (!page) continue;
    const { width: pageW, height: pageH } = page.getSize();
    const pageAspect = pageH / Math.max(1, pageW);
    const rotDeg = ann.rotation ?? 0;

    if (ann.kind === 'highlight' || ann.kind === 'rect' || ann.kind === 'redact') {
      const box = normalizedRectToPdf(ann, pageW, pageH);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const bl = rotatedBoxOrigin(cx, cy, -box.width / 2, -box.height / 2, rotDeg);
      const rotOpt = Math.abs(bl.pdfAngleDeg) >= 0.01 ? degrees(bl.pdfAngleDeg) : undefined;
      const { r, g, b } = hexToRgb01(ann.color);

      if (ann.kind === 'redact') {
        page.drawRectangle({
          x: bl.x,
          y: bl.y,
          width: box.width,
          height: box.height,
          rotate: rotOpt,
          color: rgb(0.05, 0.05, 0.06),
          opacity: 1,
        });
      } else if (ann.kind === 'highlight') {
        if (ann.shape === 'rounded') {
          const rad = Math.min(box.width / 2, box.height / 2, 14);
          const svgPath = buildRoundedRectSvgPath(box.width, box.height, rad);
          const tl = rotatedBoxOrigin(cx, cy, -box.width / 2, box.height / 2, rotDeg);
          page.drawSvgPath(svgPath, {
            x: tl.x,
            y: tl.y,
            rotate: rotOpt,
            color: rgb(r, g, b),
            opacity: ann.opacity,
            blendMode: BlendMode.Multiply,
          });
        } else {
          page.drawRectangle({
            x: bl.x,
            y: bl.y,
            width: box.width,
            height: box.height,
            rotate: rotOpt,
            color: rgb(r, g, b),
            opacity: ann.opacity,
            blendMode: BlendMode.Multiply,
          });
        }
      } else {
        page.drawRectangle({
          x: bl.x,
          y: bl.y,
          width: box.width,
          height: box.height,
          rotate: rotOpt,
          borderColor: rgb(r, g, b),
          borderWidth: ann.strokeWidth,
          borderOpacity: ann.opacity,
          color: ann.fillOpacity > 0 ? rgb(r, g, b) : undefined,
          opacity: ann.fillOpacity > 0 ? ann.fillOpacity : undefined,
        });
      }
    } else if (ann.kind === 'highlight_dot') {
      const { r, g, b } = hexToRgb01(ann.color);
      const pt = normalizedPointToPdf({ x: ann.cx, y: ann.cy }, pageW, pageH);
      page.drawCircle({
        x: pt.x,
        y: pt.y,
        size: Math.max(2, ann.radius * pageW),
        color: rgb(r, g, b),
        opacity: ann.opacity,
        blendMode: BlendMode.Multiply,
      });
    } else if (ann.kind === 'highlight_stroke') {
      if (ann.points.length >= 2) {
        const { r, g, b } = hexToRgb01(ann.color);
        const bounds = getAnnotationBounds(ann, pageAspect);
        const pts = rotDeg
          ? ann.points.map((p) =>
              rotatePointAround(p, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
            )
          : ann.points;
        const svgPath = pts
          .map(
            (p, idx) =>
              `${idx === 0 ? 'M' : 'L'} ${(p.x * pageW).toFixed(2)} ${(p.y * pageH).toFixed(2)}`
          )
          .join(' ');
        page.drawSvgPath(svgPath, {
          x: 0,
          y: pageH,
          borderColor: rgb(r, g, b),
          borderWidth: ann.strokeWidth,
          borderOpacity: ann.opacity,
          borderLineCap: LineCapStyle.Round,
          blendMode: BlendMode.Multiply,
        });
      }
    } else if (ann.kind === 'circle') {
      const box = normalizedRectToPdf(ann, pageW, pageH);
      const { r, g, b } = hexToRgb01(ann.color);
      const rotOpt = Math.abs(rotDeg) >= 0.01 ? degrees(-rotDeg) : undefined;
      page.drawEllipse({
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        xScale: box.width / 2,
        yScale: box.height / 2,
        rotate: rotOpt,
        borderColor: rgb(r, g, b),
        borderWidth: ann.strokeWidth,
        borderOpacity: ann.opacity,
        color: ann.fillOpacity > 0 ? rgb(r, g, b) : undefined,
        opacity: ann.fillOpacity > 0 ? ann.fillOpacity : undefined,
      });
    } else if (ann.kind === 'line') {
      const bounds = getAnnotationBounds(ann, pageAspect);
      const n1 = rotDeg
        ? rotatePointAround({ x: ann.x1, y: ann.y1 }, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
        : { x: ann.x1, y: ann.y1 };
      const n2 = rotDeg
        ? rotatePointAround({ x: ann.x2, y: ann.y2 }, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
        : { x: ann.x2, y: ann.y2 };
      const p1 = normalizedPointToPdf(n1, pageW, pageH);
      const p2 = normalizedPointToPdf(n2, pageW, pageH);
      const { r, g, b } = hexToRgb01(ann.color);
      page.drawLine({
        start: p1,
        end: p2,
        thickness: ann.strokeWidth,
        color: rgb(r, g, b),
      });
    } else if (ann.kind === 'arrow') {
      const bounds = getAnnotationBounds(ann, pageAspect);
      const n1 = rotDeg
        ? rotatePointAround({ x: ann.x1, y: ann.y1 }, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
        : { x: ann.x1, y: ann.y1 };
      const n2 = rotDeg
        ? rotatePointAround({ x: ann.x2, y: ann.y2 }, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
        : { x: ann.x2, y: ann.y2 };
      const sx1 = n1.x * pageW;
      const sy1 = n1.y * pageH;
      const sx2 = n2.x * pageW;
      const sy2 = n2.y * pageH;
      const dx = sx2 - sx1;
      const dy = sy2 - sy1;
      const len = Math.hypot(dx, dy);
      if (len > 2) {
        const ux = dx / len;
        const uy = dy / len;
        const headLen = Math.max(10, Math.min(24, ann.strokeWidth * 4.2));
        const headHalfW = headLen * 0.48;
        const basePtX = sx2 - ux * headLen;
        const basePtY = sy2 - uy * headLen;
        const leftX = basePtX - uy * headHalfW;
        const leftY = basePtY + ux * headHalfW;
        const rightX = basePtX + uy * headHalfW;
        const rightY = basePtY - ux * headHalfW;
        const { r, g, b } = hexToRgb01(ann.color);

        const p1Pdf = normalizedPointToPdf(n1, pageW, pageH);
        const shaftEndPdf = {
          x: sx2 - ux * (headLen * 0.72),
          y: pageH - (sy2 - uy * (headLen * 0.72)),
        };
        page.drawLine({
          start: p1Pdf,
          end: shaftEndPdf,
          thickness: ann.strokeWidth,
          color: rgb(r, g, b),
        });
        const headPath = `M ${sx2.toFixed(2)} ${sy2.toFixed(2)} L ${leftX.toFixed(2)} ${leftY.toFixed(2)} L ${rightX.toFixed(2)} ${rightY.toFixed(2)} Z`;
        page.drawSvgPath(headPath, {
          x: 0,
          y: pageH,
          color: rgb(r, g, b),
        });
      }
    } else if (ann.kind === 'draw') {
      if (ann.points.length >= 2) {
        const { r, g, b } = hexToRgb01(ann.color);
        const bounds = getAnnotationBounds(ann, pageAspect);
        const pts = rotDeg
          ? ann.points.map((p) =>
              rotatePointAround(p, { x: bounds.cx, y: bounds.cy }, rotDeg, pageAspect)
            )
          : ann.points;
        const svgPath = pts
          .map(
            (p, idx) =>
              `${idx === 0 ? 'M' : 'L'} ${(p.x * pageW).toFixed(2)} ${(p.y * pageH).toFixed(2)}`
          )
          .join(' ');
        page.drawSvgPath(svgPath, {
          x: 0,
          y: pageH,
          borderColor: rgb(r, g, b),
          borderWidth: ann.strokeWidth,
          borderOpacity: ann.opacity,
          borderLineCap: LineCapStyle.Round,
        });
      }
    } else if (ann.kind === 'text') {
      const box = normalizedRectToPdf(ann, pageW, pageH);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const font = await resolvePdfFont(
        doc,
        fontCache,
        ann.fontFamily,
        ann.bold,
        ann.italic
      );
      const { r, g, b } = hexToRgb01(ann.color);
      const effectiveSize = computeEffectiveTextFontSize(ann, pageW, pageH);
      const lineHeight = effectiveSize * 1.25;
      const maxLineW = Math.max(24, box.width - 4);
      const paragraphs = ann.text.split(/\r?\n/);
      const wrappedLines: string[] = [];

      for (const para of paragraphs) {
        if (para.length === 0) {
          wrappedLines.push('');
          continue;
        }
        const words = para.split(/(\s+)/);
        let current = '';
        for (const token of words) {
          const candidate = current + token;
          if (current.length > 0 && font.widthOfTextAtSize(candidate.trimEnd(), effectiveSize) > maxLineW) {
            wrappedLines.push(current.trimEnd());
            current = token.trimStart();
          } else {
            current = candidate;
          }
        }
        if (current.length > 0) {
          wrappedLines.push(current.trimEnd());
        }
      }

      wrappedLines.forEach((line, idx) => {
        if (line.length === 0) return;
        const lx = -box.width / 2 + 2;
        const ly = box.height / 2 - effectiveSize - idx * lineHeight;
        const pos = rotatedBoxOrigin(cx, cy, lx, ly, rotDeg);
        page.drawText(line, {
          x: pos.x,
          y: pos.y,
          size: effectiveSize,
          font,
          color: rgb(r, g, b),
          rotate:
            Math.abs(pos.pdfAngleDeg) >= 0.01 ? degrees(pos.pdfAngleDeg) : undefined,
        });
      });
    } else if (ann.kind === 'signature' || ann.kind === 'image') {
      const box = normalizedRectToPdf(ann, pageW, pageH);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const bl = rotatedBoxOrigin(cx, cy, -box.width / 2, -box.height / 2, rotDeg);
      const rotOpt = Math.abs(bl.pdfAngleDeg) >= 0.01 ? degrees(bl.pdfAngleDeg) : undefined;
      const imgOpacity = ann.kind === 'image' ? ann.opacity : 1;

      if (ann.dataUrl.startsWith('data:image/png')) {
        const img = await doc.embedPng(ann.dataUrl);
        page.drawImage(img, {
          x: bl.x,
          y: bl.y,
          width: box.width,
          height: box.height,
          opacity: imgOpacity,
          rotate: rotOpt,
        });
      } else if (
        ann.dataUrl.startsWith('data:image/jpeg') ||
        ann.dataUrl.startsWith('data:image/jpg')
      ) {
        const img = await doc.embedJpg(ann.dataUrl);
        page.drawImage(img, {
          x: bl.x,
          y: bl.y,
          width: box.width,
          height: box.height,
          opacity: imgOpacity,
          rotate: rotOpt,
        });
      }
    }
  }

  if (options?.addPageNumbers) {
    const font = await resolvePdfFont(doc, fontCache, 'Helvetica', false, false);
    const total = pages.length;
    pages.forEach((p, idx) => {
      const { width } = p.getSize();
      const label = `${idx + 1} / ${total}`;
      const textWidth = font.widthOfTextAtSize(label, 9);
      p.drawText(label, {
        x: width - textWidth - 28,
        y: 22,
        size: 9,
        font,
        color: rgb(0.45, 0.5, 0.58),
      });
    });
  }

  return doc.save();
}
