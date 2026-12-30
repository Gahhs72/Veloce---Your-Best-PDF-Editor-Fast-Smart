import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  classifyAndRefineFreehandHighlight,
  createBlankPdfBytes,
  createStarterPdfBytes,
  deletePdfPage,
  duplicatePdfPage,
  exportAnnotatedPdf,
  getAnnotationSummary,
  hexToRgb01,
  insertBlankPdfPage,
  moveAnnotationByDelta,
  movePdfPage,
  normalizedPointToPdf,
  normalizedRectToPdf,
  remapAnnotationsAfterPageAction,
  resizeBoxFromTopRight,
  rotatePdfPage,
} from './pdfEngine';
import type { PdfAnnotation } from '../types/pdf';

test('hexToRgb01 converts 6-digit and 3-digit hex cleanly', () => {
  const blue = hexToRgb01('#007AFF');
  assert.equal(Math.round(blue.r * 255), 0);
  assert.equal(Math.round(blue.g * 255), 122);
  assert.equal(Math.round(blue.b * 255), 255);

  const white = hexToRgb01('#fff');
  assert.deepEqual(white, { r: 1, g: 1, b: 1 });
});

test('normalizedRectToPdf flips Y axis from top-left UI coords to bottom-left PDF coords', () => {
  const box = normalizedRectToPdf({ x: 0.1, y: 0.2, width: 0.5, height: 0.1 }, 600, 800);
  assert.equal(box.x, 60);
  assert.equal(box.width, 300);
  assert.equal(box.height, 80);
  assert.ok(Math.abs(box.y - 560) < 0.001);

  const pt = normalizedPointToPdf({ x: 0.5, y: 0.25 }, 600, 800);
  assert.equal(pt.x, 300);
  assert.equal(pt.y, 600);
});

test('classifyAndRefineFreehandHighlight detects dot, auto-straightens wobbly lines/rays, and keeps curves', () => {
  // 1. Single tap or micro dab -> dot
  const tap = classifyAndRefineFreehandHighlight([{ x: 0.42, y: 0.35 }], 1.414);
  assert.equal(tap.outcome, 'dot');
  if (tap.outcome === 'dot') {
    assert.ok(Math.abs(tap.cx - 0.42) < 1e-6);
    assert.ok(Math.abs(tap.cy - 0.35) < 1e-6);
  }

  const tinyDab = classifyAndRefineFreehandHighlight(
    [
      { x: 0.5, y: 0.5 },
      { x: 0.504, y: 0.503 },
      { x: 0.501, y: 0.506 },
    ],
    1.414
  );
  assert.equal(tinyDab.outcome, 'dot');

  // 2. Wobbly horizontal stroke -> straightens cleanly
  const wobblyHorizontal = classifyAndRefineFreehandHighlight(
    [
      { x: 0.15, y: 0.4 },
      { x: 0.25, y: 0.408 },
      { x: 0.38, y: 0.394 },
      { x: 0.52, y: 0.405 },
      { x: 0.65, y: 0.402 },
    ],
    1.414
  );
  assert.equal(wobblyHorizontal.outcome, 'line');
  if (wobblyHorizontal.outcome === 'line') {
    assert.equal(wobblyHorizontal.start.x, 0.15);
    assert.equal(wobblyHorizontal.end.x, 0.65);
    // Nearly horizontal snaps cleanly to exact horizontal
    assert.equal(wobblyHorizontal.start.y, wobblyHorizontal.end.y);
  }

  // 3. Diagonal wobbly ray -> straightens cleanly keeping diagonal direction
  const wobblyDiagonal = classifyAndRefineFreehandHighlight(
    [
      { x: 0.2, y: 0.2 },
      { x: 0.3, y: 0.28 },
      { x: 0.4, y: 0.33 },
      { x: 0.55, y: 0.45 },
    ],
    1.414
  );
  assert.equal(wobblyDiagonal.outcome, 'line');
  if (wobblyDiagonal.outcome === 'line') {
    assert.equal(wobblyDiagonal.start.x, 0.2);
    assert.equal(wobblyDiagonal.end.x, 0.55);
    assert.equal(wobblyDiagonal.end.y, 0.45);
  }

  // 4. U-shaped arc -> stays curve
  const arc = classifyAndRefineFreehandHighlight(
    [
      { x: 0.2, y: 0.2 },
      { x: 0.3, y: 0.42 },
      { x: 0.45, y: 0.45 },
      { x: 0.55, y: 0.22 },
    ],
    1.414
  );
  assert.equal(arc.outcome, 'curve');
});

test('moveAnnotationByDelta clamps boxes and dots within page bounds', () => {
  const dotAnn: PdfAnnotation = {
    id: 'd1',
    pageIndex: 0,
    kind: 'highlight_dot',
    cx: 0.9,
    cy: 0.9,
    radius: 0.04,
    color: '#FDE047',
    opacity: 0.38,
  };
  const movedDot = moveAnnotationByDelta(dotAnn, 0.5, 0.5);
  assert.equal(movedDot.kind, 'highlight_dot');
  if (movedDot.kind === 'highlight_dot') {
    assert.ok(Math.abs(movedDot.cx - 0.96) < 1e-6);
    assert.ok(Math.abs(movedDot.cy - 0.96) < 1e-6);
  }

  const textAnn: PdfAnnotation = {
    id: 't1',
    pageIndex: 0,
    kind: 'text',
    x: 0.8,
    y: 0.85,
    width: 0.15,
    height: 0.1,
    text: 'Test',
    fontSize: 14,
    fontFamily: 'Helvetica',
    color: '#111827',
    bold: false,
    italic: false,
  };
  const moved = moveAnnotationByDelta(textAnn, 0.5, 0.5);
  assert.equal(moved.kind, 'text');
  if (moved.kind === 'text') {
    assert.ok(Math.abs(moved.x - 0.85) < 1e-6);
    assert.ok(Math.abs(moved.y - 0.9) < 1e-6);
  }
});

test('resizeBoxFromTopRight anchors bottom-left corner and clamps minimum size', () => {
  const origin = { x: 0.2, y: 0.3, width: 0.25, height: 0.2 };
  const expanded = resizeBoxFromTopRight(origin, { x: 0.65, y: 0.15 });
  assert.ok(Math.abs(expanded.x - 0.2) < 1e-6);
  assert.ok(Math.abs(expanded.y - 0.15) < 1e-6);
  assert.ok(Math.abs(expanded.width - 0.45) < 1e-6);
  // bottom was 0.3 + 0.2 = 0.5, new height = 0.5 - 0.15 = 0.35
  assert.ok(Math.abs(expanded.height - 0.35) < 1e-6);

  const shrunk = resizeBoxFromTopRight(origin, { x: 0.1, y: 0.9 });
  assert.ok(shrunk.width >= 0.035);
  assert.ok(shrunk.height >= 0.02);
  assert.ok(Math.abs(shrunk.y + shrunk.height - 0.5) < 1e-6);
});

test('remapAnnotationsAfterPageAction shifts indices cleanly on delete, duplicate, and move', () => {
  const sample: PdfAnnotation[] = [
    {
      id: 'a0',
      pageIndex: 0,
      kind: 'highlight',
      shape: 'square',
      x: 0.1,
      y: 0.1,
      width: 0.2,
      height: 0.05,
      color: '#FACC15',
      opacity: 0.35,
      strokeWidth: 1,
      fillOpacity: 0.35,
    },
    {
      id: 'a2',
      pageIndex: 2,
      kind: 'redact',
      x: 0.2,
      y: 0.2,
      width: 0.2,
      height: 0.05,
      color: '#000000',
      opacity: 1,
      strokeWidth: 1,
      fillOpacity: 1,
    },
  ];

  const afterDel = remapAnnotationsAfterPageAction(sample, { type: 'delete', index: 1 });
  assert.equal(afterDel.length, 2);
  assert.equal(afterDel[1].pageIndex, 1);

  const afterDup = remapAnnotationsAfterPageAction(sample, { type: 'duplicate', index: 0 });
  assert.equal(afterDup.length, 3);
  assert.equal(afterDup.find((a) => a.id === 'a2')?.pageIndex, 3);

  const afterMove = remapAnnotationsAfterPageAction(sample, {
    type: 'move',
    fromIndex: 2,
    toIndex: 0,
  });
  assert.equal(afterMove.find((a) => a.id === 'a2')?.pageIndex, 0);
  assert.equal(afterMove.find((a) => a.id === 'a0')?.pageIndex, 1);
});

test('pdf-lib round-trip: rounded highlight, highlight dot, and highlight stroke export cleanly', async () => {
  const starter = await createStarterPdfBytes();
  const doc1 = await PDFDocument.load(starter);
  assert.equal(doc1.getPageCount(), 3);

  const rotated = await rotatePdfPage(starter, 0, 90);
  assert.equal((await PDFDocument.load(rotated)).getPage(0).getRotation().angle, 90);

  const duplicated = await duplicatePdfPage(rotated, 0);
  const inserted = await insertBlankPdfPage(duplicated, 1);
  const moved = await movePdfPage(inserted, 4, 0);
  const deleted = await deletePdfPage(moved, 4);
  assert.equal((await PDFDocument.load(deleted)).getPageCount(), 4);

  const blank = await createBlankPdfBytes();
  assert.equal((await PDFDocument.load(blank)).getPageCount(), 1);

  const annotations: PdfAnnotation[] = [
    {
      id: 'hl-round',
      pageIndex: 0,
      kind: 'highlight',
      shape: 'rounded',
      x: 0.1,
      y: 0.3,
      width: 0.5,
      height: 0.04,
      color: '#FDE047',
      opacity: 0.36,
      strokeWidth: 0,
      fillOpacity: 0.36,
    },
    {
      id: 'hl-dot',
      pageIndex: 0,
      kind: 'highlight_dot',
      cx: 0.4,
      cy: 0.5,
      radius: 0.03,
      color: '#38BDF8',
      opacity: 0.4,
    },
    {
      id: 'hl-stroke',
      pageIndex: 0,
      kind: 'highlight_stroke',
      points: [
        { x: 0.2, y: 0.6 },
        { x: 0.7, y: 0.6 },
      ],
      color: '#4ADE80',
      strokeWidth: 16,
      opacity: 0.38,
      straightened: true,
    },
  ];

  const exported = await exportAnnotatedPdf(starter, annotations, {
    addPageNumbers: true,
  });
  const finalDoc = await PDFDocument.load(exported);
  assert.equal(finalDoc.getPageCount(), 3);
});

test('exportAnnotatedPdf renders rotated boxes, arrows, fitToBox text, and skips hidden elements', async () => {
  const blank = await createBlankPdfBytes();
  const sampleAnns: PdfAnnotation[] = [
    {
      id: 'rot-rect',
      pageIndex: 0,
      kind: 'rect',
      name: 'Cornice ruotata',
      rotation: 45,
      x: 0.2,
      y: 0.2,
      width: 0.25,
      height: 0.15,
      color: '#007AFF',
      opacity: 1,
      strokeWidth: 2,
      fillOpacity: 0.15,
    },
    {
      id: 'rot-hl-round',
      pageIndex: 0,
      kind: 'highlight',
      shape: 'rounded',
      rotation: 30,
      x: 0.1,
      y: 0.5,
      width: 0.3,
      height: 0.08,
      color: '#FDE047',
      opacity: 0.36,
      strokeWidth: 0,
      fillOpacity: 0.36,
    },
    {
      id: 'arr-1',
      pageIndex: 0,
      kind: 'arrow',
      rotation: 15,
      x1: 0.3,
      y1: 0.7,
      x2: 0.7,
      y2: 0.8,
      color: '#DC2626',
      strokeWidth: 3,
    },
    {
      id: 'txt-fit',
      pageIndex: 0,
      kind: 'text',
      rotation: -15,
      x: 0.4,
      y: 0.25,
      width: 0.35,
      height: 0.12,
      text: 'Testo adattato',
      fontSize: 12,
      fontFamily: 'Helvetica',
      color: '#0F172A',
      bold: true,
      italic: false,
      fitToBox: true,
    },
    {
      id: 'hidden-box',
      pageIndex: 0,
      kind: 'redact',
      hidden: true,
      x: 0.1,
      y: 0.1,
      width: 0.2,
      height: 0.1,
      color: '#000000',
      opacity: 1,
      strokeWidth: 0,
      fillOpacity: 1,
    },
  ];

  assert.equal(getAnnotationSummary(sampleAnns[0]), 'Cornice ruotata');
  assert.equal(getAnnotationSummary(sampleAnns[2]), 'Freccia');

  const out = await exportAnnotatedPdf(blank, sampleAnns, { addPageNumbers: false });
  const loaded = await PDFDocument.load(out);
  assert.equal(loaded.getPageCount(), 1);
  assert.ok(out.byteLength > blank.byteLength);
});

test('exportAnnotatedPdf wraps long multi-paragraph text without throwing', async () => {
  const blank = await createBlankPdfBytes();
  const longTextAnn: PdfAnnotation = {
    id: 'txt-wrap',
    pageIndex: 0,
    kind: 'text',
    x: 0.1,
    y: 0.15,
    width: 0.22,
    height: 0.18,
    text: 'Questo testo molto lungo deve andare a capo automaticamente dentro il riquadro.\nSeconda riga ben distanziata.',
    fontSize: 14,
    fontFamily: 'Helvetica',
    color: '#0F172A',
    bold: false,
    italic: false,
    fitToBox: false,
  };
  const out = await exportAnnotatedPdf(blank, [longTextAnn]);
  const loaded = await PDFDocument.load(out);
  assert.equal(loaded.getPageCount(), 1);
  assert.ok(out.byteLength > blank.byteLength);
});


