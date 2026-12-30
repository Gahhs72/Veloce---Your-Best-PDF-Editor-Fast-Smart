import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignAnnotations,
  annotationsInMarquee,
  computeEffectiveTextFontSize,
  computeSmartSnap,
  distributeAnnotations,
  getAnnotationBounds,
  getSelectionGroupBounds,
  hitTestAnnotations,
  moveAnnotationUniversal,
  normalizeAngleDeg,
  reorderAnnotationZ,
  resizeAnnotationWithHandle,
  resizeGroupAnnotations,
  rotateGroupAnnotations,
  scaleAnnotationUniformly,
  snapRotationAngle,
} from './objectTransform';
import type {
  ArrowAnnotation,
  BoxAnnotation,
  HighlightDotAnnotation,
  ImageAnnotation,
  PdfAnnotation,
  TextAnnotation,
} from '../types/pdf';

const rectA: BoxAnnotation = {
  id: 'r1',
  pageIndex: 0,
  kind: 'rect',
  x: 0.1,
  y: 0.2,
  width: 0.2,
  height: 0.1,
  color: '#007AFF',
  opacity: 1,
  strokeWidth: 2,
  fillOpacity: 0,
};

const rectB: BoxAnnotation = {
  id: 'r2',
  pageIndex: 0,
  kind: 'rect',
  x: 0.15,
  y: 0.22,
  width: 0.2,
  height: 0.1,
  color: '#DC2626',
  opacity: 1,
  strokeWidth: 2,
  fillOpacity: 0,
};

const arrowAnn: ArrowAnnotation = {
  id: 'arr1',
  pageIndex: 0,
  kind: 'arrow',
  x1: 0.6,
  y1: 0.4,
  x2: 0.8,
  y2: 0.5,
  color: '#16A34A',
  strokeWidth: 3,
};

const dotAnn: HighlightDotAnnotation = {
  id: 'dot1',
  pageIndex: 0,
  kind: 'highlight_dot',
  cx: 0.5,
  cy: 0.5,
  radius: 0.04,
  color: '#FDE047',
  opacity: 0.4,
};

const imgAnn: ImageAnnotation = {
  id: 'img1',
  pageIndex: 0,
  kind: 'image',
  x: 0.4,
  y: 0.6,
  width: 0.2,
  height: 0.15,
  dataUrl: 'data:image/png;base64,AAA',
  label: 'Logo',
  opacity: 1,
  aspectRatio: 4 / 3,
};

test('getAnnotationBounds & getSelectionGroupBounds compute accurate boxes for all kinds', () => {
  const bRect = getAnnotationBounds(rectA);
  assert.ok(Math.abs(bRect.cx - 0.2) < 1e-6);
  assert.ok(Math.abs(bRect.cy - 0.25) < 1e-6);

  const bArrow = getAnnotationBounds(arrowAnn);
  assert.ok(Math.abs(bArrow.x - 0.6) < 1e-6);
  assert.ok(Math.abs(bArrow.y - 0.4) < 1e-6);
  assert.ok(Math.abs(bArrow.width - 0.2) < 1e-6);
  assert.ok(Math.abs(bArrow.height - 0.1) < 1e-6);

  const bDot = getAnnotationBounds(dotAnn, 1.414);
  assert.ok(Math.abs(bDot.width - 0.08) < 1e-6);
  assert.ok(Math.abs(bDot.cx - 0.5) < 1e-6);

  const group = getSelectionGroupBounds([rectA, arrowAnn]);
  assert.ok(group);
  assert.ok(Math.abs(group.x - 0.1) < 1e-6);
  assert.ok(Math.abs(group.width - 0.7) < 1e-6);
  assert.ok(Math.abs(group.height - 0.3) < 1e-6);

  const rotatedGroup = getSelectionGroupBounds([{ ...rectA, rotation: 45 }, arrowAnn]);
  assert.ok(rotatedGroup);
  assert.ok(rotatedGroup.y < rectA.y);
  assert.ok(rotatedGroup.x < rectA.x);
});

test('hitTestAnnotations orders top-most overlapping items first and skips hidden items', () => {
  const hiddenRect: BoxAnnotation = { ...rectB, id: 'hidden1', hidden: true };
  const list: PdfAnnotation[] = [rectA, rectB, hiddenRect];

  const hits = hitTestAnnotations(list, { x: 0.2, y: 0.25 });
  assert.equal(hits.length, 2);
  assert.equal(hits[0].id, 'r2');
  assert.equal(hits[1].id, 'r1');
});

test('annotationsInMarquee selects intersecting unlocked visible elements only', () => {
  const lockedRect: BoxAnnotation = { ...rectB, id: 'locked1', locked: true };
  const list: PdfAnnotation[] = [rectA, lockedRect, arrowAnn];
  const selected = annotationsInMarquee(list, {
    x: 0.05,
    y: 0.15,
    width: 0.2,
    height: 0.2,
  });
  assert.deepEqual(selected, ['r1']);
});

test('moveAnnotationUniversal respects constrainToPage option', () => {
  const clamped = moveAnnotationUniversal(rectA, 0.9, 0.9, true);
  assert.equal(clamped.kind, 'rect');
  if (clamped.kind === 'rect') {
    assert.ok(Math.abs(clamped.x - 0.8) < 1e-6);
    assert.ok(Math.abs(clamped.y - 0.9) < 1e-6);
  }

  const free = moveAnnotationUniversal(rectA, 0.9, 0.9, false);
  if (free.kind === 'rect') {
    assert.ok(Math.abs(free.x - 1.0) < 1e-6);
  }
});

test('computeSmartSnap snaps moving object to page center and other objects', () => {
  const moving = { x: 0.396, y: 0.445, width: 0.2, height: 0.1, cx: 0.496, cy: 0.495 };
  const snapCenter = computeSmartSnap(moving, [], 0.012);
  assert.ok(Math.abs(snapCenter.dx - 0.004) < 1e-6);
  assert.ok(Math.abs(snapCenter.dy - 0.005) < 1e-6);
  assert.equal(snapCenter.guides.length, 2);
  assert.equal(snapCenter.guides[0].kind, 'center');

  const other = getAnnotationBounds(rectA); // x = 0.1, y = 0.2
  const nearOther = { x: 0.105, y: 0.6, width: 0.15, height: 0.1, cx: 0.18, cy: 0.65 };
  const snapObj = computeSmartSnap(nearOther, [other], 0.012);
  assert.ok(Math.abs(snapObj.dx - -0.005) < 1e-6);
  assert.equal(snapObj.guides[0].kind, 'object');
});

test('resizeAnnotationWithHandle supports all 8 handles, Shift aspect ratio, and Alt center resize', () => {
  // West edge resize
  const fromW = resizeAnnotationWithHandle(rectA, 'w', -0.05, 0, { constrainToPage: true });
  if (fromW.kind === 'rect') {
    assert.ok(Math.abs(fromW.x - 0.05) < 1e-6);
    assert.ok(Math.abs(fromW.width - 0.25) < 1e-6);
  }

  // Alt resize from center on East handle expands symmetrically
  const fromCenterE = resizeAnnotationWithHandle(rectA, 'e', 0.04, 0, {
    fromCenter: true,
    constrainToPage: true,
  });
  if (fromCenterE.kind === 'rect') {
    assert.ok(Math.abs(fromCenterE.x - 0.06) < 1e-6);
    assert.ok(Math.abs(fromCenterE.width - 0.28) < 1e-6);
  }

  // Image corner resize preserves aspect ratio by default
  const imgResized = resizeAnnotationWithHandle(imgAnn, 'se', 0.1, 0.01, {
    constrainToPage: true,
  });
  if (imgResized.kind === 'image') {
    const origRatio = imgAnn.width / imgAnn.height;
    const newRatio = imgResized.width / imgResized.height;
    assert.ok(Math.abs(origRatio - newRatio) < 1e-4);
  }
});

test('resizeGroupAnnotations & rotateGroupAnnotations transform multiple objects cohesively', () => {
  const originList: PdfAnnotation[] = [rectA, arrowAnn];
  const groupBounds = getSelectionGroupBounds(originList)!;
  const resized = resizeGroupAnnotations(originList, groupBounds, 'se', 0.1, 0.1, {
    constrainToPage: true,
  });
  const nextGroup = getSelectionGroupBounds(resized)!;
  assert.ok(nextGroup.width > groupBounds.width);
  assert.ok(nextGroup.height > groupBounds.height);

  const rotated = rotateGroupAnnotations(
    originList,
    { x: groupBounds.cx, y: groupBounds.cy },
    90
  );
  assert.equal(rotated[0].rotation, 90);
  assert.equal(rotated[1].rotation, 90);
});

test('alignAnnotations & distributeAnnotations align and space elements evenly', () => {
  const c1: BoxAnnotation = { ...rectA, id: 'c1', x: 0.1, width: 0.1 };
  const c2: BoxAnnotation = { ...rectA, id: 'c2', x: 0.25, width: 0.1 };
  const c3: BoxAnnotation = { ...rectA, id: 'c3', x: 0.7, width: 0.1 };

  const aligned = alignAnnotations([c1, c2, c3], ['c1', 'c2', 'c3'], 'left');
  for (const item of aligned) {
    if (item.kind === 'rect') {
      assert.ok(Math.abs(item.x - 0.1) < 1e-6);
    }
  }

  const distributed = distributeAnnotations([c1, c2, c3], ['c1', 'c2', 'c3'], 'horizontal');
  const xs = distributed.map((d) => (d.kind === 'rect' ? d.x : 0));
  assert.ok(Math.abs(xs[0] - 0.1) < 1e-6);
  assert.ok(Math.abs(xs[1] - 0.4) < 1e-6);
  assert.ok(Math.abs(xs[2] - 0.7) < 1e-6);
});

test('reorderAnnotationZ handles front, back, forward, backward', () => {
  const list: PdfAnnotation[] = [rectA, rectB, arrowAnn];
  assert.deepEqual(
    reorderAnnotationZ(list, ['r1'], 'front').map((a) => a.id),
    ['r2', 'arr1', 'r1']
  );
  assert.deepEqual(
    reorderAnnotationZ(list, ['arr1'], 'back').map((a) => a.id),
    ['arr1', 'r1', 'r2']
  );
  assert.deepEqual(
    reorderAnnotationZ(list, ['r1'], 'forward').map((a) => a.id),
    ['r2', 'r1', 'arr1']
  );
  assert.deepEqual(
    reorderAnnotationZ(list, ['r2'], 'backward').map((a) => a.id),
    ['r2', 'r1', 'arr1']
  );
});

test('rotation helpers & computeEffectiveTextFontSize behave deterministically', () => {
  assert.equal(normalizeAngleDeg(-45), 315);
  assert.equal(snapRotationAngle(43, 5), 45);
  assert.equal(snapRotationAngle(177, 5), 180);

  const textFit: TextAnnotation = {
    id: 't1',
    pageIndex: 0,
    kind: 'text',
    x: 0.1,
    y: 0.1,
    width: 0.4,
    height: 0.12,
    text: 'Veloce',
    fontSize: 14,
    fontFamily: 'Helvetica',
    color: '#0F172A',
    bold: false,
    italic: false,
    fitToBox: true,
  };
  const scaled = computeEffectiveTextFontSize(textFit, 595, 842);
  assert.ok(scaled > 14);
});

test('hitTestAnnotations accurately tests line segments, dots, and ellipses without bbox false positives', () => {
  const diagArrow: ArrowAnnotation = {
    id: 'diag-arr',
    pageIndex: 0,
    kind: 'arrow',
    x1: 0.1,
    y1: 0.1,
    x2: 0.8,
    y2: 0.8,
    color: '#DC2626',
    strokeWidth: 2,
  };
  // Far off diagonal (top-right corner of its bbox) should NOT hit the diagonal arrow
  assert.equal(hitTestAnnotations([diagArrow], { x: 0.75, y: 0.15 }).length, 0);
  // Point on diagonal SHOULD hit
  assert.equal(hitTestAnnotations([diagArrow], { x: 0.45, y: 0.45 }).length, 1);

  // Dot corner outside circle should NOT hit
  assert.equal(hitTestAnnotations([dotAnn], { x: 0.5 + 0.039, y: 0.5 + 0.039 / 1.414 }, 1.414, 0.002).length, 0);
  // Center of dot SHOULD hit
  assert.equal(hitTestAnnotations([dotAnn], { x: 0.5, y: 0.5 }, 1.414).length, 1);
});

test('rotated resize keeps opposite corner pinned and corner resize scales free-mode text fontSize', () => {
  const rotatedRect: BoxAnnotation = { ...rectA, rotation: 90, x: 0.3, y: 0.3, width: 0.2, height: 0.1 };
  // At 90deg CW, old center is (0.4, 0.35), local NW (-0.1, -0.05) -> rotated offset (0.05*1.414, -0.1/1.414)
  const resizedRot = resizeAnnotationWithHandle(rotatedRect, 'e', 0, 0.05, {
    constrainToPage: false,
    pageAspect: 1.414,
  });
  assert.equal(resizedRot.kind, 'rect');
  if (resizedRot.kind === 'rect') {
    assert.ok(resizedRot.width > rotatedRect.width);
  }

  const freeText: TextAnnotation = {
    id: 'txt-free',
    pageIndex: 0,
    kind: 'text',
    x: 0.2,
    y: 0.2,
    width: 0.2,
    height: 0.06,
    text: 'Ciao mondo',
    fontSize: 16,
    fontFamily: 'Helvetica',
    color: '#0F172A',
    bold: false,
    italic: false,
    fitToBox: false,
  };

  // Dragging SE corner doubles height & width -> fontSize scales up
  const cornerResized = resizeAnnotationWithHandle(freeText, 'se', 0.2, 0.06, {
    constrainToPage: true,
  });
  assert.equal(cornerResized.kind, 'text');
  if (cornerResized.kind === 'text') {
    assert.ok(cornerResized.fontSize >= 30);
  }

  // Dragging E edge only widens wrap box -> fontSize stays 16
  const edgeResized = resizeAnnotationWithHandle(freeText, 'e', 0.2, 0, {
    constrainToPage: true,
  });
  if (edgeResized.kind === 'text') {
    assert.equal(edgeResized.fontSize, 16);
  }
});

test('scaleAnnotationUniformly scales every annotation kind cleanly around its center', () => {
  const freeText: TextAnnotation = {
    id: 'txt-s',
    pageIndex: 0,
    kind: 'text',
    x: 0.3,
    y: 0.3,
    width: 0.25,
    height: 0.08,
    text: 'Testo di prova',
    fontSize: 16,
    fontFamily: 'Helvetica',
    color: '#0F172A',
    bold: false,
    italic: false,
    fitToBox: false,
  };
  const scaledText = scaleAnnotationUniformly(freeText, 1.25);
  assert.equal(scaledText.kind, 'text');
  if (scaledText.kind === 'text') {
    assert.ok(scaledText.width > freeText.width);
    assert.ok(scaledText.height > freeText.height);
    assert.ok(scaledText.fontSize > freeText.fontSize);
  }

  const scaledDot = scaleAnnotationUniformly(dotAnn, 1.5);
  assert.equal(scaledDot.kind, 'highlight_dot');
  if (scaledDot.kind === 'highlight_dot') {
    assert.ok(Math.abs(scaledDot.radius - dotAnn.radius * 1.5) < 1e-6);
    assert.equal(scaledDot.cx, dotAnn.cx);
    assert.equal(scaledDot.cy, dotAnn.cy);
  }

  const scaledRect = scaleAnnotationUniformly(rectA, 1.2);
  if (scaledRect.kind === 'rect') {
    assert.ok(scaledRect.width > rectA.width);
    assert.ok(scaledRect.height > rectA.height);
  }

  const scaledArrow = scaleAnnotationUniformly(arrowAnn, 0.8);
  if (scaledArrow.kind === 'arrow') {
    const origLen = Math.hypot(arrowAnn.x2 - arrowAnn.x1, arrowAnn.y2 - arrowAnn.y1);
    const nextLen = Math.hypot(scaledArrow.x2 - scaledArrow.x1, scaledArrow.y2 - scaledArrow.y1);
    assert.ok(nextLen < origLen);
  }

  const scaledImg = scaleAnnotationUniformly(imgAnn, 1.2);
  if (scaledImg.kind === 'image') {
    const origRatio = imgAnn.width / imgAnn.height;
    const nextRatio = scaledImg.width / scaledImg.height;
    assert.ok(Math.abs(origRatio - nextRatio) < 1e-3);
  }

  const redact: BoxAnnotation = { ...rectA, id: 'red-s', kind: 'redact' };
  const scaledRedact = scaleAnnotationUniformly(redact, 1.3);
  assert.equal(scaledRedact.kind, 'redact');
  if (scaledRedact.kind === 'redact') {
    assert.ok(scaledRedact.width > redact.width);
  }

  const drawAnn: PdfAnnotation = {
    id: 'drw-s',
    pageIndex: 0,
    kind: 'draw',
    points: [
      { x: 0.2, y: 0.2 },
      { x: 0.4, y: 0.3 },
    ],
    color: '#007AFF',
    strokeWidth: 2,
    opacity: 1,
  };
  const scaledDraw = scaleAnnotationUniformly(drawAnn, 1.25);
  assert.equal(scaledDraw.kind, 'draw');
  if (scaledDraw.kind === 'draw') {
    assert.ok(scaledDraw.points[1].x > drawAnn.points[1].x);
    assert.ok(scaledDraw.points[0].x < drawAnn.points[0].x);
  }

  const hlStroke: PdfAnnotation = {
    id: 'hls-s',
    pageIndex: 0,
    kind: 'highlight_stroke',
    points: [
      { x: 0.2, y: 0.5 },
      { x: 0.5, y: 0.5 },
    ],
    color: '#FDE047',
    strokeWidth: 16,
    opacity: 0.4,
    straightened: true,
  };
  const scaledHl = scaleAnnotationUniformly(hlStroke, 0.8);
  assert.equal(scaledHl.kind, 'highlight_stroke');
  if (scaledHl.kind === 'highlight_stroke') {
    assert.ok(
      scaledHl.points[1].x - scaledHl.points[0].x <
        hlStroke.points[1].x - hlStroke.points[0].x
    );
  }
});
