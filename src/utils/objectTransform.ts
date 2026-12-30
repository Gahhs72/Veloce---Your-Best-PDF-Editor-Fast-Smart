import type { PdfAnnotation, TextAnnotation } from '../types/pdf';

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export interface NormalizedBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface SmartGuide {
  axis: 'x' | 'y';
  pos: number;
  kind: 'center' | 'margin' | 'object';
}

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';
export type ZOrderAction = 'front' | 'back' | 'forward' | 'backward';

export function clampVal(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeAngleDeg(deg: number): number {
  const n = ((deg % 360) + 360) % 360;
  return Number(n.toFixed(1));
}

export const PRESET_ROTATION_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function snapRotationAngle(deg: number, thresholdDeg = 5): number {
  const norm = normalizeAngleDeg(deg);
  for (const preset of PRESET_ROTATION_ANGLES) {
    const diff = Math.min(Math.abs(norm - preset), Math.abs(norm - (preset + 360)));
    if (diff <= thresholdDeg) {
      return preset === 360 ? 0 : preset;
    }
  }
  return norm;
}

export function rotatePointAround(
  pt: { x: number; y: number },
  center: { x: number; y: number },
  angleDeg: number,
  pageAspect = 1.414
): { x: number; y: number } {
  if (Math.abs(angleDeg) < 0.01) return pt;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - center.x;
  const dy = (pt.y - center.y) * pageAspect;
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  return {
    x: center.x + rx,
    y: center.y + ry / Math.max(0.1, pageAspect),
  };
}

/**
 * Computes the normalized bounding box for any annotation type.
 */
export function getAnnotationBounds(
  ann: PdfAnnotation,
  pageAspect = 1.414
): NormalizedBounds {
  if (ann.kind === 'highlight_dot') {
    const halfW = Math.max(0.008, ann.radius);
    const halfH = halfW / Math.max(0.1, pageAspect);
    return {
      x: ann.cx - halfW,
      y: ann.cy - halfH,
      width: halfW * 2,
      height: halfH * 2,
      cx: ann.cx,
      cy: ann.cy,
    };
  }

  if (ann.kind === 'line' || ann.kind === 'arrow') {
    const minX = Math.min(ann.x1, ann.x2);
    const maxX = Math.max(ann.x1, ann.x2);
    const minY = Math.min(ann.y1, ann.y2);
    const maxY = Math.max(ann.y1, ann.y2);
    const width = Math.max(0.012, maxX - minX);
    const height = Math.max(0.012, maxY - minY);
    return {
      x: minX,
      y: minY,
      width,
      height,
      cx: minX + width / 2,
      cy: minY + height / 2,
    };
  }

  if (ann.kind === 'draw' || ann.kind === 'highlight_stroke') {
    if (ann.points.length === 0) {
      return { x: 0.5, y: 0.5, width: 0.02, height: 0.02, cx: 0.51, cy: 0.51 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of ann.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const padX = 0.008;
    const padY = 0.006;
    const x = minX - padX;
    const y = minY - padY;
    const width = Math.max(0.02, maxX - minX + padX * 2);
    const height = Math.max(0.015, maxY - minY + padY * 2);
    return {
      x,
      y,
      width,
      height,
      cx: x + width / 2,
      cy: y + height / 2,
    };
  }

  return {
    x: ann.x,
    y: ann.y,
    width: ann.width,
    height: ann.height,
    cx: ann.x + ann.width / 2,
    cy: ann.y + ann.height / 2,
  };
}

export function getVisualAABB(
  ann: PdfAnnotation,
  pageAspect = 1.414
): NormalizedBounds {
  const b = getAnnotationBounds(ann, pageAspect);
  if (!ann.rotation || Math.abs(ann.rotation) < 0.01) {
    return b;
  }
  const center = { x: b.cx, y: b.cy };
  const corners = [
    rotatePointAround({ x: b.x, y: b.y }, center, ann.rotation, pageAspect),
    rotatePointAround({ x: b.x + b.width, y: b.y }, center, ann.rotation, pageAspect),
    rotatePointAround({ x: b.x + b.width, y: b.y + b.height }, center, ann.rotation, pageAspect),
    rotatePointAround({ x: b.x, y: b.y + b.height }, center, ann.rotation, pageAspect),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  const width = Math.max(0.01, maxX - minX);
  const height = Math.max(0.01, maxY - minY);
  return {
    x: minX,
    y: minY,
    width,
    height,
    cx: minX + width / 2,
    cy: minY + height / 2,
  };
}

export function getSelectionGroupBounds(
  anns: PdfAnnotation[],
  pageAspect = 1.414
): NormalizedBounds | null {
  if (anns.length === 0) return null;
  if (anns.length === 1) {
    return getAnnotationBounds(anns[0], pageAspect);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const ann of anns) {
    const b = getVisualAABB(ann, pageAspect);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  const width = Math.max(0.01, maxX - minX);
  const height = Math.max(0.01, maxY - minY);
  return {
    x: minX,
    y: minY,
    width,
    height,
    cx: minX + width / 2,
    cy: minY + height / 2,
  };
}

function distPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pageAspect = 1.414
): number {
  const dx = x2 - x1;
  const dy = (y2 - y1) * pageAspect;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) {
    return Math.hypot(px - x1, (py - y1) * pageAspect);
  }
  const t = clampVal(
    ((px - x1) * dx + ((py - y1) * pageAspect) * dy) / lenSq,
    0,
    1
  );
  const projX = x1 + t * dx;
  const projY = y1 + t * (y2 - y1);
  return Math.hypot(px - projX, (py - projY) * pageAspect);
}

/**
 * Returns all visible annotations on the page at `pt`, ordered top-most first.
 * Uses geometry-accurate hit testing for strokes, lines, arrows, dots, and ellipses.
 */
export function hitTestAnnotations(
  pageAnnotations: PdfAnnotation[],
  pt: { x: number; y: number },
  pageAspect = 1.414,
  tolerance = 0.012
): PdfAnnotation[] {
  const hits: PdfAnnotation[] = [];
  for (let i = pageAnnotations.length - 1; i >= 0; i--) {
    const ann = pageAnnotations[i];
    if (ann.hidden) continue;
    const b = getAnnotationBounds(ann, pageAspect);
    const localPt = ann.rotation
      ? rotatePointAround(pt, { x: b.cx, y: b.cy }, -ann.rotation, pageAspect)
      : pt;

    if (ann.kind === 'highlight_dot') {
      const dist = Math.hypot(localPt.x - ann.cx, (localPt.y - ann.cy) * pageAspect);
      if (dist <= Math.max(0.008, ann.radius) + tolerance) {
        hits.push(ann);
      }
      continue;
    }

    if (ann.kind === 'line' || ann.kind === 'arrow') {
      const strokeTol = Math.max(tolerance, (ann.strokeWidth * 0.65) / 595 + 0.01);
      const dist = distPointToSegment(
        localPt.x,
        localPt.y,
        ann.x1,
        ann.y1,
        ann.x2,
        ann.y2,
        pageAspect
      );
      if (dist <= strokeTol) {
        hits.push(ann);
      }
      continue;
    }

    if (ann.kind === 'draw' || ann.kind === 'highlight_stroke') {
      if (ann.points.length === 0) continue;
      const strokeTol = Math.max(tolerance, (ann.strokeWidth * 0.65) / 595 + 0.01);
      let minDist = Infinity;
      if (ann.points.length === 1) {
        minDist = Math.hypot(
          localPt.x - ann.points[0].x,
          (localPt.y - ann.points[0].y) * pageAspect
        );
      } else {
        for (let k = 0; k < ann.points.length - 1; k++) {
          const d = distPointToSegment(
            localPt.x,
            localPt.y,
            ann.points[k].x,
            ann.points[k].y,
            ann.points[k + 1].x,
            ann.points[k + 1].y,
            pageAspect
          );
          if (d < minDist) minDist = d;
        }
      }
      if (minDist <= strokeTol) {
        hits.push(ann);
      }
      continue;
    }

    if (ann.kind === 'circle') {
      const rx = Math.max(0.01, b.width / 2) + tolerance;
      const ry = Math.max(0.01, b.height / 2) + tolerance / Math.max(0.5, pageAspect);
      const normDist =
        Math.pow((localPt.x - b.cx) / rx, 2) + Math.pow((localPt.y - b.cy) / ry, 2);
      if (normDist <= 1.05) {
        hits.push(ann);
      }
      continue;
    }

    if (
      localPt.x >= b.x - tolerance &&
      localPt.x <= b.x + b.width + tolerance &&
      localPt.y >= b.y - tolerance &&
      localPt.y <= b.y + b.height + tolerance
    ) {
      hits.push(ann);
    }
  }
  return hits;
}

export function annotationsInMarquee(
  pageAnnotations: PdfAnnotation[],
  marquee: { x: number; y: number; width: number; height: number },
  pageAspect = 1.414
): string[] {
  const mx2 = marquee.x + marquee.width;
  const my2 = marquee.y + marquee.height;
  const ids: string[] = [];
  for (const ann of pageAnnotations) {
    if (ann.hidden || ann.locked) continue;
    const b = getVisualAABB(ann, pageAspect);
    const bx2 = b.x + b.width;
    const by2 = b.y + b.height;
    const intersects = !(bx2 < marquee.x || b.x > mx2 || by2 < marquee.y || b.y > my2);
    if (intersects) {
      ids.push(ann.id);
    }
  }
  return ids;
}

export function moveAnnotationUniversal(
  ann: PdfAnnotation,
  dx: number,
  dy: number,
  constrainToPage = true,
  pageAspect = 1.414
): PdfAnnotation {
  if (!constrainToPage) {
    if (ann.kind === 'highlight_dot') {
      return { ...ann, cx: ann.cx + dx, cy: ann.cy + dy };
    }
    if (ann.kind === 'line' || ann.kind === 'arrow') {
      return {
        ...ann,
        x1: ann.x1 + dx,
        y1: ann.y1 + dy,
        x2: ann.x2 + dx,
        y2: ann.y2 + dy,
      };
    }
    if (ann.kind === 'draw' || ann.kind === 'highlight_stroke') {
      return {
        ...ann,
        points: ann.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      };
    }
    return { ...ann, x: ann.x + dx, y: ann.y + dy };
  }

  if (ann.kind === 'highlight_dot') {
    const rX = ann.radius;
    const rY = ann.radius / Math.max(0.1, pageAspect);
    return {
      ...ann,
      cx: clampVal(ann.cx + dx, rX, 1 - rX),
      cy: clampVal(ann.cy + dy, rY, 1 - rY),
    };
  }

  if (ann.kind === 'line' || ann.kind === 'arrow') {
    const minX = Math.min(ann.x1, ann.x2);
    const maxX = Math.max(ann.x1, ann.x2);
    const minY = Math.min(ann.y1, ann.y2);
    const maxY = Math.max(ann.y1, ann.y2);
    const cdx = clampVal(dx, -minX, 1 - maxX);
    const cdy = clampVal(dy, -minY, 1 - maxY);
    return {
      ...ann,
      x1: ann.x1 + cdx,
      y1: ann.y1 + cdy,
      x2: ann.x2 + cdx,
      y2: ann.y2 + cdy,
    };
  }

  if (ann.kind === 'draw' || ann.kind === 'highlight_stroke') {
    if (ann.points.length === 0) return ann;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of ann.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const cdx = clampVal(dx, -minX, 1 - maxX);
    const cdy = clampVal(dy, -minY, 1 - maxY);
    return {
      ...ann,
      points: ann.points.map((p) => ({ x: p.x + cdx, y: p.y + cdy })),
    };
  }

  return {
    ...ann,
    x: clampVal(ann.x + dx, 0, Math.max(0, 1 - ann.width)),
    y: clampVal(ann.y + dy, 0, Math.max(0, 1 - ann.height)),
  };
}

/**
 * Computes smart alignment snapping against page center, margins, edges, and other objects.
 */
export function computeSmartSnap(
  moving: NormalizedBounds,
  others: NormalizedBounds[],
  threshold = 0.012
): { dx: number; dy: number; guides: SmartGuide[] } {
  const xTargets: Array<{ pos: number; kind: SmartGuide['kind'] }> = [
    { pos: 0.5, kind: 'center' },
    { pos: 0.05, kind: 'margin' },
    { pos: 0.95, kind: 'margin' },
    { pos: 0, kind: 'margin' },
    { pos: 1, kind: 'margin' },
  ];
  const yTargets: Array<{ pos: number; kind: SmartGuide['kind'] }> = [
    { pos: 0.5, kind: 'center' },
    { pos: 0.05, kind: 'margin' },
    { pos: 0.95, kind: 'margin' },
    { pos: 0, kind: 'margin' },
    { pos: 1, kind: 'margin' },
  ];

  for (const ob of others) {
    xTargets.push(
      { pos: ob.x, kind: 'object' },
      { pos: ob.cx, kind: 'object' },
      { pos: ob.x + ob.width, kind: 'object' }
    );
    yTargets.push(
      { pos: ob.y, kind: 'object' },
      { pos: ob.cy, kind: 'object' },
      { pos: ob.y + ob.height, kind: 'object' }
    );
  }

  const movingXs = [moving.x, moving.cx, moving.x + moving.width];
  const movingYs = [moving.y, moving.cy, moving.y + moving.height];

  let bestDx = 0;
  let bestXDist = threshold;
  let bestXGuide: SmartGuide | null = null;

  for (const mx of movingXs) {
    for (const tgt of xTargets) {
      const dist = Math.abs(mx - tgt.pos);
      if (dist < bestXDist) {
        bestXDist = dist;
        bestDx = tgt.pos - mx;
        bestXGuide = { axis: 'x', pos: tgt.pos, kind: tgt.kind };
      }
    }
  }

  let bestDy = 0;
  let bestYDist = threshold;
  let bestYGuide: SmartGuide | null = null;

  for (const my of movingYs) {
    for (const tgt of yTargets) {
      const dist = Math.abs(my - tgt.pos);
      if (dist < bestYDist) {
        bestYDist = dist;
        bestDy = tgt.pos - my;
        bestYGuide = { axis: 'y', pos: tgt.pos, kind: tgt.kind };
      }
    }
  }

  const guides: SmartGuide[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return { dx: bestDx, dy: bestDy, guides };
}

export function resizeRectByHandle(
  origin: { x: number; y: number; width: number; height: number },
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: {
    preserveAspect?: boolean;
    fromCenter?: boolean;
    constrainToPage?: boolean;
    minW?: number;
    minH?: number;
  }
): { x: number; y: number; width: number; height: number } {
  const minW = options?.minW ?? 0.025;
  const minH = options?.minH ?? 0.015;
  const fromCenter = Boolean(options?.fromCenter);
  const preserveAspect = Boolean(options?.preserveAspect);
  const constrainToPage = options?.constrainToPage ?? true;

  let left = origin.x;
  let right = origin.x + origin.width;
  let top = origin.y;
  let bottom = origin.y + origin.height;

  const hasW = handle.includes('w');
  const hasE = handle.includes('e');
  const hasN = handle.includes('n');
  const hasS = handle.includes('s');

  if (fromCenter) {
    if (hasE) {
      right += dx;
      left -= dx;
    } else if (hasW) {
      left += dx;
      right -= dx;
    }
    if (hasS) {
      bottom += dy;
      top -= dy;
    } else if (hasN) {
      top += dy;
      bottom -= dy;
    }
  } else {
    if (hasE) right += dx;
    if (hasW) left += dx;
    if (hasS) bottom += dy;
    if (hasN) top += dy;
  }

  if (right - left < minW) {
    if (hasW && !hasE) left = right - minW;
    else right = left + minW;
  }
  if (bottom - top < minH) {
    if (hasN && !hasS) top = bottom - minH;
    else bottom = top + minH;
  }

  let width = right - left;
  let height = bottom - top;

  if (preserveAspect && origin.width > 0 && origin.height > 0) {
    const aspect = origin.width / origin.height;
    if ((hasE || hasW) && !(hasN || hasS)) {
      const targetH = Math.max(minH, width / aspect);
      const cy = (top + bottom) / 2;
      top = cy - targetH / 2;
      bottom = cy + targetH / 2;
      height = targetH;
    } else if ((hasN || hasS) && !(hasE || hasW)) {
      const targetW = Math.max(minW, height * aspect);
      const cx = (left + right) / 2;
      left = cx - targetW / 2;
      right = cx + targetW / 2;
      width = targetW;
    } else {
      const scaleW = width / origin.width;
      const scaleH = height / origin.height;
      const uniform = Math.max(scaleW, scaleH);
      const targetW = Math.max(minW, origin.width * uniform);
      const targetH = Math.max(minH, origin.height * uniform);
      if (fromCenter) {
        const cx = origin.x + origin.width / 2;
        const cy = origin.y + origin.height / 2;
        left = cx - targetW / 2;
        top = cy - targetH / 2;
      } else {
        if (hasW) left = right - targetW;
        if (hasN) top = bottom - targetH;
      }
      width = targetW;
      height = targetH;
    }
  }

  if (constrainToPage) {
    left = clampVal(left, 0, 1 - minW);
    top = clampVal(top, 0, 1 - minH);
    width = Math.min(width, 1 - left);
    height = Math.min(height, 1 - top);
  }

  return { x: left, y: top, width, height };
}

export function setAnnotationBounds(
  origin: PdfAnnotation,
  nextRect: { x: number; y: number; width: number; height: number },
  pageAspect = 1.414
): PdfAnnotation {
  const safeW = Math.max(0.015, nextRect.width);
  const safeH = Math.max(0.012, nextRect.height);

  if (origin.kind === 'highlight_dot') {
    const rFromW = safeW / 2;
    const rFromH = (safeH * Math.max(0.1, pageAspect)) / 2;
    return {
      ...origin,
      cx: nextRect.x + safeW / 2,
      cy: nextRect.y + safeH / 2,
      radius: Math.max(0.008, Math.min(0.25, Math.min(rFromW, rFromH))),
    };
  }

  if (origin.kind === 'line' || origin.kind === 'arrow') {
    const ob = getAnnotationBounds(origin, pageAspect);
    const spanX = Math.abs(origin.x2 - origin.x1);
    const spanY = Math.abs(origin.y2 - origin.y1);
    const sx = spanX < 1e-4 ? 0 : safeW / Math.max(0.005, ob.width);
    const sy = spanY < 1e-4 ? 0 : safeH / Math.max(0.005, ob.height);
    const newCx = nextRect.x + safeW / 2;
    const newCy = nextRect.y + safeH / 2;
    return {
      ...origin,
      x1: spanX < 1e-4 ? newCx : nextRect.x + (origin.x1 - ob.x) * sx,
      y1: spanY < 1e-4 ? newCy : nextRect.y + (origin.y1 - ob.y) * sy,
      x2: spanX < 1e-4 ? newCx : nextRect.x + (origin.x2 - ob.x) * sx,
      y2: spanY < 1e-4 ? newCy : nextRect.y + (origin.y2 - ob.y) * sy,
    };
  }

  if (origin.kind === 'draw' || origin.kind === 'highlight_stroke') {
    if (origin.points.length === 0) return origin;
    let rawMinX = Infinity;
    let rawMaxX = -Infinity;
    let rawMinY = Infinity;
    let rawMaxY = -Infinity;
    for (const p of origin.points) {
      if (p.x < rawMinX) rawMinX = p.x;
      if (p.x > rawMaxX) rawMaxX = p.x;
      if (p.y < rawMinY) rawMinY = p.y;
      if (p.y > rawMaxY) rawMaxY = p.y;
    }
    const padX = Math.min(0.008, safeW * 0.25);
    const padY = Math.min(0.006, safeH * 0.25);
    const innerX = nextRect.x + padX;
    const innerY = nextRect.y + padY;
    const innerW = Math.max(0.004, safeW - padX * 2);
    const innerH = Math.max(0.003, safeH - padY * 2);
    const rawSpanX = rawMaxX - rawMinX;
    const rawSpanY = rawMaxY - rawMinY;

    return {
      ...origin,
      points: origin.points.map((p) => ({
        x:
          rawSpanX < 1e-4
            ? innerX + innerW / 2
            : innerX + ((p.x - rawMinX) / rawSpanX) * innerW,
        y:
          rawSpanY < 1e-4
            ? innerY + innerH / 2
            : innerY + ((p.y - rawMinY) / rawSpanY) * innerH,
      })),
    };
  }

  return {
    ...origin,
    x: nextRect.x,
    y: nextRect.y,
    width: safeW,
    height: safeH,
  };
}

export function resizeAnnotationWithHandle(
  origin: PdfAnnotation,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: {
    preserveAspect?: boolean;
    fromCenter?: boolean;
    constrainToPage?: boolean;
    pageAspect?: number;
  }
): PdfAnnotation {
  const pageAspect = options?.pageAspect ?? 1.414;
  const ob = getAnnotationBounds(origin, pageAspect);
  const rot = origin.rotation ?? 0;

  // Rotate pointer delta into the element's local unrotated space if rotated
  let localDx = dx;
  let localDy = dy;
  if (Math.abs(rot) >= 0.01) {
    const rad = (-rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const scaledDy = dy * pageAspect;
    localDx = dx * cos - scaledDy * sin;
    localDy = (dx * sin + scaledDy * cos) / Math.max(0.1, pageAspect);
  }

  const preserveAspect =
    options?.preserveAspect ||
    origin.kind === 'highlight_dot' ||
    ((origin.kind === 'image' || origin.kind === 'signature') &&
      (handle.length === 2 || Boolean(options?.preserveAspect)));

  const localResized = resizeRectByHandle(ob, handle, localDx, localDy, {
    preserveAspect,
    fromCenter: options?.fromCenter,
    constrainToPage: Math.abs(rot) < 0.01 ? options?.constrainToPage : false,
  });

  let nextRect = localResized;

  // When rotated, keep the opposite handle (or center if fromCenter) pinned in page space
  if (Math.abs(rot) >= 0.01) {
    const oldCenter = { x: ob.cx, y: ob.cy };
    const nextW = localResized.width;
    const nextH = localResized.height;

    if (options?.fromCenter) {
      nextRect = {
        x: oldCenter.x - nextW / 2,
        y: oldCenter.y - nextH / 2,
        width: nextW,
        height: nextH,
      };
    } else {
      const hasW = handle.includes('w');
      const hasE = handle.includes('e');
      const hasN = handle.includes('n');
      const hasS = handle.includes('s');

      const oldAnchorOffset = {
        x: hasW ? ob.width / 2 : hasE ? -ob.width / 2 : 0,
        y: hasN ? ob.height / 2 : hasS ? -ob.height / 2 : 0,
      };
      const anchorPage = rotatePointAround(
        { x: oldCenter.x + oldAnchorOffset.x, y: oldCenter.y + oldAnchorOffset.y },
        oldCenter,
        rot,
        pageAspect
      );

      const newAnchorOffset = {
        x: hasW ? nextW / 2 : hasE ? -nextW / 2 : 0,
        y: hasN ? nextH / 2 : hasS ? -nextH / 2 : 0,
      };
      const rotatedNewOffset = rotatePointAround(
        newAnchorOffset,
        { x: 0, y: 0 },
        rot,
        pageAspect
      );
      const newCenter = {
        x: anchorPage.x - rotatedNewOffset.x,
        y: anchorPage.y - rotatedNewOffset.y,
      };
      nextRect = {
        x: newCenter.x - nextW / 2,
        y: newCenter.y - nextH / 2,
        width: nextW,
        height: nextH,
      };
    }
  }

  let updated = setAnnotationBounds(origin, nextRect, pageAspect);

  // Corner handles scale free-mode text fontSize proportionally so resizing text is immediately visible
  if (updated.kind === 'text' && origin.kind === 'text' && !origin.fitToBox && handle.length === 2) {
    const scaleY = nextRect.height / Math.max(0.01, ob.height);
    const scaleX = nextRect.width / Math.max(0.01, ob.width);
    const scale = Math.min(scaleX, scaleY);
    updated = {
      ...updated,
      fontSize: clampVal(Math.round(origin.fontSize * scale), 8, 96),
    };
  }

  return updated;
}

export function resizeGroupAnnotations(
  originAnns: PdfAnnotation[],
  originGroupBounds: NormalizedBounds,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  options?: {
    preserveAspect?: boolean;
    fromCenter?: boolean;
    constrainToPage?: boolean;
    pageAspect?: number;
  }
): PdfAnnotation[] {
  const pageAspect = options?.pageAspect ?? 1.414;
  const nextGroup = resizeRectByHandle(originGroupBounds, handle, dx, dy, {
    preserveAspect: options?.preserveAspect,
    fromCenter: options?.fromCenter,
    constrainToPage: options?.constrainToPage,
  });

  const sx = nextGroup.width / Math.max(0.005, originGroupBounds.width);
  const sy = nextGroup.height / Math.max(0.005, originGroupBounds.height);

  return originAnns.map((ann) => {
    const b = getAnnotationBounds(ann, pageAspect);
    const relX = (b.x - originGroupBounds.x) * sx;
    const relY = (b.y - originGroupBounds.y) * sy;
    let next = setAnnotationBounds(
      ann,
      {
        x: nextGroup.x + relX,
        y: nextGroup.y + relY,
        width: b.width * sx,
        height: b.height * sy,
      },
      pageAspect
    );
    if (next.kind === 'text' && ann.kind === 'text' && !ann.fitToBox && handle.length === 2) {
      const uniformScale = Math.min(sx, sy);
      next = {
        ...next,
        fontSize: clampVal(Math.round(ann.fontSize * uniformScale), 8, 96),
      };
    }
    return next;
  });
}

export function rotateGroupAnnotations(
  originAnns: PdfAnnotation[],
  groupCenter: { x: number; y: number },
  deltaDeg: number,
  pageAspect = 1.414
): PdfAnnotation[] {
  return originAnns.map((ann) => {
    const b = getAnnotationBounds(ann, pageAspect);
    const rotatedCenter = rotatePointAround(
      { x: b.cx, y: b.cy },
      groupCenter,
      deltaDeg,
      pageAspect
    );
    const moved = moveAnnotationUniversal(
      ann,
      rotatedCenter.x - b.cx,
      rotatedCenter.y - b.cy,
      false,
      pageAspect
    );
    return {
      ...moved,
      rotation: normalizeAngleDeg((ann.rotation ?? 0) + deltaDeg),
    };
  });
}

export function alignAnnotations(
  all: PdfAnnotation[],
  selectedIds: string[],
  mode: AlignMode,
  pageAspect = 1.414
): PdfAnnotation[] {
  const targetSet = new Set(selectedIds);
  const selected = all.filter((a) => targetSet.has(a.id) && !a.locked);
  if (selected.length < 2) return all;

  const group = getSelectionGroupBounds(selected, pageAspect);
  if (!group) return all;

  return all.map((ann) => {
    if (!targetSet.has(ann.id) || ann.locked) return ann;
    const b = getAnnotationBounds(ann, pageAspect);
    let dx = 0;
    let dy = 0;
    switch (mode) {
      case 'left':
        dx = group.x - b.x;
        break;
      case 'centerX':
        dx = group.cx - b.cx;
        break;
      case 'right':
        dx = group.x + group.width - (b.x + b.width);
        break;
      case 'top':
        dy = group.y - b.y;
        break;
      case 'centerY':
        dy = group.cy - b.cy;
        break;
      case 'bottom':
        dy = group.y + group.height - (b.y + b.height);
        break;
    }
    return moveAnnotationUniversal(ann, dx, dy, true, pageAspect);
  });
}

export function distributeAnnotations(
  all: PdfAnnotation[],
  selectedIds: string[],
  axis: DistributeAxis,
  pageAspect = 1.414
): PdfAnnotation[] {
  const targetSet = new Set(selectedIds);
  const items = all
    .filter((a) => targetSet.has(a.id) && !a.locked)
    .map((ann) => ({ ann, bounds: getAnnotationBounds(ann, pageAspect) }));

  if (items.length < 3) return all;

  if (axis === 'horizontal') {
    items.sort((a, b) => a.bounds.x - b.bounds.x);
    const firstLeft = items[0].bounds.x;
    const lastRight =
      items[items.length - 1].bounds.x + items[items.length - 1].bounds.width;
    const totalW = items.reduce((acc, item) => acc + item.bounds.width, 0);
    const gap = (lastRight - firstLeft - totalW) / (items.length - 1);

    let cursor = firstLeft;
    const deltaById = new Map<string, { dx: number; dy: number }>();
    for (const item of items) {
      deltaById.set(item.ann.id, { dx: cursor - item.bounds.x, dy: 0 });
      cursor += item.bounds.width + gap;
    }
    return all.map((ann) => {
      const d = deltaById.get(ann.id);
      return d ? moveAnnotationUniversal(ann, d.dx, d.dy, true, pageAspect) : ann;
    });
  }

  items.sort((a, b) => a.bounds.y - b.bounds.y);
  const firstTop = items[0].bounds.y;
  const lastBottom =
    items[items.length - 1].bounds.y + items[items.length - 1].bounds.height;
  const totalH = items.reduce((acc, item) => acc + item.bounds.height, 0);
  const gap = (lastBottom - firstTop - totalH) / (items.length - 1);

  let cursor = firstTop;
  const deltaById = new Map<string, { dx: number; dy: number }>();
  for (const item of items) {
    deltaById.set(item.ann.id, { dx: 0, dy: cursor - item.bounds.y });
    cursor += item.bounds.height + gap;
  }
  return all.map((ann) => {
    const d = deltaById.get(ann.id);
    return d ? moveAnnotationUniversal(ann, d.dx, d.dy, true, pageAspect) : ann;
  });
}

export function reorderAnnotationZ(
  all: PdfAnnotation[],
  ids: string[],
  action: ZOrderAction
): PdfAnnotation[] {
  if (ids.length === 0) return all;
  const targetSet = new Set(ids);
  const selected = all.filter((a) => targetSet.has(a.id));
  if (selected.length === 0) return all;

  if (action === 'front') {
    return [...all.filter((a) => !targetSet.has(a.id)), ...selected];
  }
  if (action === 'back') {
    return [...selected, ...all.filter((a) => !targetSet.has(a.id))];
  }

  const next = [...all];
  if (action === 'forward') {
    for (let i = next.length - 2; i >= 0; i--) {
      if (targetSet.has(next[i].id) && !targetSet.has(next[i + 1].id)) {
        const tmp = next[i];
        next[i] = next[i + 1];
        next[i + 1] = tmp;
      }
    }
    return next;
  }

  // backward
  for (let i = 1; i < next.length; i++) {
    if (targetSet.has(next[i].id) && !targetSet.has(next[i - 1].id)) {
      const tmp = next[i];
      next[i] = next[i - 1];
      next[i - 1] = tmp;
    }
  }
  return next;
}

/**
 * Computes effective font size when a TextAnnotation uses fitToBox mode.
 */
export function computeEffectiveTextFontSize(
  ann: TextAnnotation,
  pageWidthPt = 595,
  pageHeightPt = 842
): number {
  if (!ann.fitToBox) return ann.fontSize;
  const boxW = Math.max(24, ann.width * pageWidthPt);
  const boxH = Math.max(16, ann.height * pageHeightPt);
  const lines = (ann.text || ' ').split(/\r?\n/);
  const maxChars = Math.max(1, ...lines.map((l) => l.length));
  const byHeight = boxH / Math.max(1, lines.length * 1.28);
  const byWidth = boxW / Math.max(1, maxChars * 0.56);
  return clampVal(Math.round(Math.min(byHeight, byWidth)), 8, 72);
}

/**
 * Uniformly scales any annotation around its visual center.
 * Used by quick "Più piccolo" / "Più grande" controls for effortless resizing.
 */
export function scaleAnnotationUniformly(
  ann: PdfAnnotation,
  factor: number,
  constrainToPage = true,
  pageAspect = 1.414
): PdfAnnotation {
  const safeFactor = clampVal(factor, 0.4, 2.5);

  if (ann.kind === 'highlight_dot') {
    const nextRadius = clampVal(ann.radius * safeFactor, 0.008, 0.25);
    return moveAnnotationUniversal(
      { ...ann, radius: nextRadius },
      0,
      0,
      constrainToPage,
      pageAspect
    );
  }

  const b = getAnnotationBounds(ann, pageAspect);
  let nextW = clampVal(b.width * safeFactor, 0.025, constrainToPage ? 0.96 : 2.0);
  let nextH = clampVal(b.height * safeFactor, 0.015, constrainToPage ? 0.96 : 2.0);
  if (ann.kind === 'image' || ann.kind === 'signature') {
    const aspect = b.width / Math.max(0.001, b.height);
    if (nextW / Math.max(0.001, nextH) > aspect) {
      nextW = nextH * aspect;
    } else {
      nextH = nextW / Math.max(0.001, aspect);
    }
  }

  let nextX = b.cx - nextW / 2;
  let nextY = b.cy - nextH / 2;
  if (constrainToPage) {
    nextX = clampVal(nextX, 0, Math.max(0, 1 - nextW));
    nextY = clampVal(nextY, 0, Math.max(0, 1 - nextH));
  }

  let updated = setAnnotationBounds(
    ann,
    { x: nextX, y: nextY, width: nextW, height: nextH },
    pageAspect
  );

  if (updated.kind === 'text' && ann.kind === 'text' && !ann.fitToBox) {
    updated = {
      ...updated,
      fontSize: clampVal(Math.round(ann.fontSize * safeFactor), 8, 96),
    };
  }

  return updated;
}

