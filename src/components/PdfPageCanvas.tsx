import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Layers, Lock, RotateCw } from 'lucide-react';
import type {
  ArrowAnnotation,
  BoxAnnotation,
  DrawAnnotation,
  EditorTool,
  HighlightDotAnnotation,
  HighlightStrokeAnnotation,
  ImageAnnotation,
  LineAnnotation,
  PdfAnnotation,
  SavedSignature,
  SignatureAnnotation,
  TextAnnotation,
  ToolStyleSettings,
} from '../types/pdf';
import {
  clamp01,
  classifyAndRefineFreehandHighlight,
  getAnnotationSummary,
  hexToRgb01,
  resizeBoxFromTopRight,
} from '../utils/pdfEngine';
import {
  annotationsInMarquee,
  computeEffectiveTextFontSize,
  computeSmartSnap,
  getAnnotationBounds,
  getSelectionGroupBounds,
  hitTestAnnotations,
  moveAnnotationUniversal,
  normalizeAngleDeg,
  resizeAnnotationWithHandle,
  resizeGroupAnnotations,
  rotateGroupAnnotations,
  snapRotationAngle,
  type NormalizedBounds,
  type ResizeHandle,
  type SmartGuide,
} from '../utils/objectTransform';
import { renderPdfPageToCanvas } from '../utils/pdfRenderer';

interface ResizeBubbleProps {
  visible: boolean;
  testId: string;
  ariaLabel: string;
  onPointerDown: (e: React.PointerEvent) => void;
  style?: React.CSSProperties;
  className?: string;
}

const ResizeBubble: React.FC<ResizeBubbleProps> = ({
  visible,
  testId,
  ariaLabel,
  onPointerDown,
  style,
  className = '-top-3.5 -right-3.5',
}) => (
  <motion.button
    type="button"
    data-testid={testId}
    aria-label={ariaLabel}
    onPointerDown={onPointerDown}
    initial={{ opacity: 0.4, scale: 0.78 }}
    animate={{
      opacity: visible ? 1 : 0,
      scale: visible ? 1 : 0.75,
    }}
    whileHover={{ scale: 1.14 }}
    transition={{ type: 'spring', stiffness: 460, damping: 24 }}
    style={{
      position: 'absolute',
      pointerEvents: visible ? 'auto' : 'none',
      ...style,
    }}
    className={`liquid-glass-marble absolute z-20 w-7 h-7 rounded-full flex items-center justify-center text-blue-600 dark:text-blue-300 cursor-nesw-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${className}`}
  >
    <svg viewBox="0 0 18 18" fill="none" className="w-3.5 h-3.5" aria-hidden="true">
      <path
        d="M4.25 13.75L13.75 4.25"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
      />
      <path
        d="M9.5 4.25H13.75V8.5"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.25 9.5V13.75H8.5"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </motion.button>
);

const HANDLES: Array<{ id: ResizeHandle; posClass: string; cursor: string }> = [
  { id: 'nw', posClass: '-top-1.5 -left-1.5', cursor: 'cursor-nwse-resize' },
  { id: 'n', posClass: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'ne', posClass: '-top-1.5 -right-1.5', cursor: 'cursor-nesw-resize' },
  { id: 'e', posClass: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'cursor-ew-resize' },
  { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursor: 'cursor-nwse-resize' },
  { id: 's', posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursor: 'cursor-nesw-resize' },
  { id: 'w', posClass: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'cursor-ew-resize' },
];

export interface PendingImageAsset {
  dataUrl: string;
  label: string;
  aspectRatio: number;
}

interface PdfPageCanvasProps {
  pdfBytes: Uint8Array;
  pageIndex: number;
  zoom: number;
  activeTool: EditorTool;
  toolSettings: ToolStyleSettings;
  annotations: PdfAnnotation[];
  selectedIds: string[];
  activeSignature: SavedSignature | null;
  pendingImage: PendingImageAsset | null;
  autoEditTextId?: string | null;
  constrainToPage: boolean;
  snapEnabled: boolean;
  snapRotation: boolean;
  onSelectIds: (ids: string[]) => void;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onUpdateAnnotation: (ann: PdfAnnotation, pushHistory?: boolean) => void;
  onUpdateAnnotations: (nextAnns: PdfAnnotation[], pushHistory?: boolean) => void;
  onBeginEditSession?: () => void;
  onAutoSelectTool?: () => void;
  onRequestSignatureModal: () => void;
  onRequestImagePicker: () => void;
  onConsumePendingImage?: () => void;
  onConsumeAutoEditTextId?: () => void;
  onPageDimensions?: (dims: { width: number; height: number }) => void;
}

type DragInteraction =
  | {
      mode: 'move_multi';
      startNormX: number;
      startNormY: number;
      originAnns: PdfAnnotation[];
      originGroupBounds: NormalizedBounds;
      otherBounds: NormalizedBounds[];
      lastAnns: PdfAnnotation[];
      moved: boolean;
    }
  | {
      mode: 'resize_handle';
      handle: ResizeHandle;
      startNormX: number;
      startNormY: number;
      isSingle: boolean;
      originAnns: PdfAnnotation[];
      originGroupBounds: NormalizedBounds;
      lastAnns: PdfAnnotation[];
    }
  | {
      mode: 'rotate_group';
      centerPx: { x: number; y: number };
      centerNorm: { x: number; y: number };
      startPointerAngleDeg: number;
      isSingle: boolean;
      originAnns: PdfAnnotation[];
      lastAnns: PdfAnnotation[];
      liveAngleDeg: number;
    }
  | {
      mode: 'marquee';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    }
  | {
      mode: 'resize_box_tr';
      annId: string;
      startNormX: number;
      startNormY: number;
      originAnn: BoxAnnotation;
      lastAnn: BoxAnnotation;
    }
  | {
      mode: 'resize_line_end';
      annId: string;
      endKey: 'p1' | 'p2';
      originLine: LineAnnotation | ArrowAnnotation;
      lastLine: LineAnnotation | ArrowAnnotation;
    }
  | {
      mode: 'resize_dot';
      annId: string;
      originDot: HighlightDotAnnotation;
      lastDot: HighlightDotAnnotation;
    }
  | {
      mode: 'create_box';
      kind: 'highlight' | 'rect' | 'circle' | 'redact';
      highlightShape?: 'square' | 'rounded';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    }
  | {
      mode: 'create_line';
      kind: 'line' | 'arrow';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    }
  | {
      mode: 'create_draw';
      points: Array<{ x: number; y: number }>;
    }
  | {
      mode: 'create_highlight_freehand';
      points: Array<{ x: number; y: number }>;
    };

export const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfBytes,
  pageIndex,
  zoom,
  activeTool,
  toolSettings,
  annotations,
  selectedIds,
  activeSignature,
  pendingImage,
  autoEditTextId,
  constrainToPage,
  snapEnabled,
  snapRotation,
  onSelectIds,
  onAddAnnotation,
  onUpdateAnnotation,
  onUpdateAnnotations,
  onBeginEditSession,
  onAutoSelectTool,
  onRequestSignatureModal,
  onRequestImagePicker,
  onConsumePendingImage,
  onConsumeAutoEditTextId,
  onPageDimensions,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);
  const textEditHistoryCommittedRef = useRef(false);

  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({
    width: Math.round(595 * zoom),
    height: Math.round(842 * zoom),
  });
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragInteraction | null>(null);
  const [hoveredShapeId, setHoveredShapeId] = useState<string | null>(null);
  const [activeGuides, setActiveGuides] = useState<SmartGuide[]>([]);
  const [overlapHits, setOverlapHits] = useState<{
    pt: { x: number; y: number };
    hits: PdfAnnotation[];
  } | null>(null);

  useLayoutEffect(() => {
    if (!editingTextId) return;
    const el = textInputRef.current;
    if (el) {
      el.focus();
      if (el.value === 'Scrivi qui' || el.value === 'Nuovo testo') {
        el.select();
      } else {
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }
  }, [editingTextId]);

  useEffect(() => {
    if (!autoEditTextId) return;
    const match = annotations.find(
      (a) => a.id === autoEditTextId && a.pageIndex === pageIndex && a.kind === 'text' && !a.locked
    );
    if (match) {
      textEditHistoryCommittedRef.current = false;
      setEditingTextId(autoEditTextId);
      onConsumeAutoEditTextId?.();
    }
  }, [autoEditTextId, annotations, pageIndex, onConsumeAutoEditTextId]);

  useEffect(() => {
    if (activeTool !== 'text' && activeTool !== 'select') {
      setEditingTextId(null);
    }
    if (activeTool !== 'select') {
      setOverlapHits(null);
    }
  }, [activeTool]);

  const pageAspect = pageSize.height / Math.max(1, pageSize.width);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageAnnotations = useMemo(
    () => annotations.filter((a) => a.pageIndex === pageIndex && !a.hidden),
    [annotations, pageIndex]
  );

  const selectedPageAnns = useMemo(
    () => pageAnnotations.filter((a) => selectedSet.has(a.id)),
    [pageAnnotations, selectedSet]
  );

  const selectionBounds = useMemo(() => {
    if (selectedPageAnns.length === 0) return null;
    if (selectedPageAnns.length === 1) {
      return getAnnotationBounds(selectedPageAnns[0], pageAspect);
    }
    return getSelectionGroupBounds(selectedPageAnns, pageAspect);
  }, [selectedPageAnns, pageAspect]);

  const selectionRotation =
    selectedPageAnns.length === 1 ? (selectedPageAnns[0].rotation ?? 0) : 0;
  const anySelectedLocked = selectedPageAnns.some((a) => a.locked);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ac = new AbortController();
    setRendering(true);
    setRenderError(null);

    renderPdfPageToCanvas(pdfBytes, pageIndex, canvas, zoom, ac.signal)
      .then((dims) => {
        if (!ac.signal.aborted) {
          setPageSize({ width: dims.widthCss, height: dims.heightCss });
          onPageDimensions?.({ width: dims.widthCss, height: dims.heightCss });
          setRendering(false);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (
          typeof err === 'object' &&
          err !== null &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (!ac.signal.aborted) {
          setRenderError(
            err instanceof Error
              ? err.message
              : 'Non riesco a visualizzare questa pagina del PDF.'
          );
          setRendering(false);
        }
      });

    return () => ac.abort();
  }, [pdfBytes, pageIndex, zoom, onPageDimensions]);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  };

  const expandIdsWithGroup = (id: string, useGroup = true): string[] => {
    const item = pageAnnotations.find((a) => a.id === id);
    if (!item) return [id];
    if (!useGroup || !item.groupId) return [id];
    return pageAnnotations.filter((a) => a.groupId === item.groupId).map((a) => a.id);
  };

  const beginMoveSelection = (
    e: React.PointerEvent,
    clickedAnn: PdfAnnotation,
    hitsAtPoint: PdfAnnotation[] = []
  ) => {
    if (activeTool !== 'select') return;
    e.stopPropagation();

    const isToggleModifier = e.shiftKey || e.metaKey || e.ctrlKey;
    const groupIds = expandIdsWithGroup(clickedAnn.id, !e.altKey);

    let nextSelectedIds: string[];
    if (isToggleModifier) {
      const next = new Set(selectedIds);
      const allPresent = groupIds.every((id) => next.has(id));
      for (const id of groupIds) {
        if (allPresent) next.delete(id);
        else next.add(id);
      }
      nextSelectedIds = Array.from(next);
      onSelectIds(nextSelectedIds);
    } else if (selectedSet.has(clickedAnn.id)) {
      nextSelectedIds = selectedIds;
    } else {
      nextSelectedIds = groupIds;
      onSelectIds(nextSelectedIds);
    }

    const pt = toNormalized(e.clientX, e.clientY);
    if (hitsAtPoint.length > 1) {
      setOverlapHits({ pt, hits: hitsAtPoint });
    } else {
      const hits = hitTestAnnotations(pageAnnotations, pt, pageAspect);
      if (hits.length > 1) setOverlapHits({ pt, hits });
      else setOverlapHits(null);
    }

    const nextSet = new Set(nextSelectedIds);
    const movingAnns = pageAnnotations.filter((a) => nextSet.has(a.id) && !a.locked);
    if (movingAnns.length === 0) return;

    const originGroupBounds = getSelectionGroupBounds(movingAnns, pageAspect);
    if (!originGroupBounds) return;
    const otherBounds = pageAnnotations
      .filter((a) => !nextSet.has(a.id))
      .map((a) => getAnnotationBounds(a, pageAspect));

    stageRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'move_multi',
      startNormX: pt.x,
      startNormY: pt.y,
      originAnns: movingAnns,
      originGroupBounds,
      otherBounds,
      lastAnns: movingAnns,
      moved: false,
    });
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'TEXTAREA') return;

    const pt = toNormalized(e.clientX, e.clientY);

    if (activeTool === 'select') {
      const hits = hitTestAnnotations(pageAnnotations, pt, pageAspect);
      if (hits.length === 0) {
        setOverlapHits(null);
        if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
          onSelectIds([]);
        }
        setEditingTextId(null);
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragState({
          mode: 'marquee',
          startX: pt.x,
          startY: pt.y,
          curX: pt.x,
          curY: pt.y,
        });
        return;
      }

      // If multiple overlapping items exist, allow cycling if user clicks exact top-most selected item without modifier
      const topHit = hits[0];
      let chosenHit = topHit;
      if (hits.length > 1 && selectedIds.length === 1 && selectedIds[0] === topHit.id) {
        // Keep topHit ready for drag; overlap picker pill lets user switch cleanly or click-through
        setOverlapHits({ pt, hits });
      }
      beginMoveSelection(e, chosenHit, hits);
      return;
    }

    if (activeTool === 'text') {
      // Never spawn text boxes by clicking on the empty PDF canvas.
      // Text boxes are created exclusively via the dedicated "Testo" button.
      const hits = hitTestAnnotations(pageAnnotations, pt, pageAspect);
      const hitText = hits.find((h) => h.kind === 'text' && !h.locked);
      if (hitText) {
        e.preventDefault();
        onSelectIds([hitText.id]);
        textEditHistoryCommittedRef.current = false;
        setEditingTextId(hitText.id);
        return;
      }
      if (editingTextId) {
        textEditHistoryCommittedRef.current = false;
        setEditingTextId(null);
      }
      return;
    }

    if (activeTool === 'signature') {
      if (!activeSignature) {
        onRequestSignatureModal();
        return;
      }
      const id = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const width = 0.24;
      const height = 0.095;
      const sigAnn: SignatureAnnotation = {
        id,
        pageIndex,
        kind: 'signature',
        x: clamp01(Math.min(1 - width, pt.x - width / 2)),
        y: clamp01(Math.min(1 - height, pt.y - height / 2)),
        width,
        height,
        dataUrl: activeSignature.dataUrl,
        label: activeSignature.label,
      };
      onAddAnnotation(sigAnn);
      onSelectIds([id]);
      onAutoSelectTool?.();
      return;
    }

    if (activeTool === 'image') {
      if (!pendingImage) {
        onRequestImagePicker();
        return;
      }
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const width = 0.28;
      const rawH = (width / Math.max(0.2, pendingImage.aspectRatio)) / Math.max(0.2, pageAspect);
      const height = Math.max(0.06, Math.min(0.45, rawH));
      const imgAnn: ImageAnnotation = {
        id,
        pageIndex,
        kind: 'image',
        x: clamp01(Math.min(1 - width, pt.x - width / 2)),
        y: clamp01(Math.min(1 - height, pt.y - height / 2)),
        width,
        height,
        dataUrl: pendingImage.dataUrl,
        label: pendingImage.label,
        opacity: 1,
        aspectRatio: pendingImage.aspectRatio,
      };
      onAddAnnotation(imgAnn);
      onSelectIds([id]);
      onConsumePendingImage?.();
      onAutoSelectTool?.();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'highlight' && toolSettings.highlightMode === 'freehand') {
      setDragState({
        mode: 'create_highlight_freehand',
        points: [pt],
      });
      return;
    }

    if (
      activeTool === 'highlight' ||
      activeTool === 'rect' ||
      activeTool === 'circle' ||
      activeTool === 'redact'
    ) {
      setDragState({
        mode: 'create_box',
        kind: activeTool,
        highlightShape:
          activeTool === 'highlight'
            ? toolSettings.highlightMode === 'rounded'
              ? 'rounded'
              : 'square'
            : undefined,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      });
      return;
    }

    if (activeTool === 'line' || activeTool === 'arrow') {
      setDragState({
        mode: 'create_line',
        kind: activeTool,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y,
      });
      return;
    }

    if (activeTool === 'draw') {
      setDragState({
        mode: 'create_draw',
        points: [pt],
      });
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = toNormalized(e.clientX, e.clientY);

    if (dragState.mode === 'move_multi') {
      let dx = pt.x - dragState.startNormX;
      let dy = pt.y - dragState.startNormY;
      const movedEnough = Math.hypot(dx, dy) > 0.002;
      if (movedEnough) {
        setOverlapHits(null);
      }

      if (snapEnabled && !e.altKey) {
        const candidateBounds: NormalizedBounds = {
          ...dragState.originGroupBounds,
          x: dragState.originGroupBounds.x + dx,
          y: dragState.originGroupBounds.y + dy,
          cx: dragState.originGroupBounds.cx + dx,
          cy: dragState.originGroupBounds.cy + dy,
        };
        const snap = computeSmartSnap(candidateBounds, dragState.otherBounds, 0.011);
        dx += snap.dx;
        dy += snap.dy;
        setActiveGuides(snap.guides);
      } else {
        setActiveGuides([]);
      }

      const nextAnns = dragState.originAnns.map((ann) =>
        moveAnnotationUniversal(ann, dx, dy, constrainToPage, pageAspect)
      );
      setDragState({ ...dragState, lastAnns: nextAnns, moved: dragState.moved || movedEnough });
      onUpdateAnnotations(nextAnns, false);
      return;
    }

    if (dragState.mode === 'resize_handle') {
      const dx = pt.x - dragState.startNormX;
      const dy = pt.y - dragState.startNormY;
      const nextAnns = dragState.isSingle
        ? [
            resizeAnnotationWithHandle(dragState.originAnns[0], dragState.handle, dx, dy, {
              preserveAspect: e.shiftKey,
              fromCenter: e.altKey,
              constrainToPage,
              pageAspect,
            }),
          ]
        : resizeGroupAnnotations(
            dragState.originAnns,
            dragState.originGroupBounds,
            dragState.handle,
            dx,
            dy,
            {
              preserveAspect: e.shiftKey,
              fromCenter: e.altKey,
              constrainToPage,
              pageAspect,
            }
          );
      setDragState({ ...dragState, lastAnns: nextAnns });
      onUpdateAnnotations(nextAnns, false);
      return;
    }

    if (dragState.mode === 'rotate_group') {
      const curAngleDeg =
        (Math.atan2(e.clientY - dragState.centerPx.y, e.clientX - dragState.centerPx.x) * 180) /
        Math.PI;
      const rawDelta = curAngleDeg - dragState.startPointerAngleDeg;
      const shouldSnap = snapRotation || e.shiftKey;

      let nextAnns: PdfAnnotation[];
      let liveAngleDeg = 0;

      if (dragState.isSingle) {
        const origin = dragState.originAnns[0];
        const rawTarget = (origin.rotation ?? 0) + rawDelta;
        const targetRot = shouldSnap
          ? snapRotationAngle(rawTarget, 5)
          : normalizeAngleDeg(rawTarget);
        liveAngleDeg = targetRot;
        nextAnns = [{ ...origin, rotation: targetRot }];
      } else {
        const snappedDelta = shouldSnap ? snapRotationAngle(rawDelta, 5) : rawDelta;
        liveAngleDeg = normalizeAngleDeg(snappedDelta);
        nextAnns = rotateGroupAnnotations(
          dragState.originAnns,
          dragState.centerNorm,
          snappedDelta,
          pageAspect
        );
      }

      setDragState({ ...dragState, lastAnns: nextAnns, liveAngleDeg });
      onUpdateAnnotations(nextAnns, false);
      return;
    }

    if (dragState.mode === 'marquee') {
      setDragState({ ...dragState, curX: pt.x, curY: pt.y });
      return;
    }

    if (dragState.mode === 'resize_box_tr') {
      const dx = pt.x - dragState.startNormX;
      const dy = pt.y - dragState.startNormY;
      const targetPt = {
        x: dragState.originAnn.x + dragState.originAnn.width + dx,
        y: dragState.originAnn.y + dy,
      };
      const resizedRect = resizeBoxFromTopRight(dragState.originAnn, targetPt);
      const resized: BoxAnnotation = {
        ...dragState.originAnn,
        ...resizedRect,
      };
      setDragState({ ...dragState, lastAnn: resized });
      onUpdateAnnotation(resized, false);
      return;
    }

    if (dragState.mode === 'resize_line_end') {
      const updatedLine: LineAnnotation | ArrowAnnotation =
        dragState.endKey === 'p1'
          ? { ...dragState.originLine, x1: pt.x, y1: pt.y }
          : { ...dragState.originLine, x2: pt.x, y2: pt.y };
      setDragState({ ...dragState, lastLine: updatedLine });
      onUpdateAnnotation(updatedLine, false);
      return;
    }

    if (dragState.mode === 'resize_dot') {
      const dx = pt.x - dragState.originDot.cx;
      const dy = (pt.y - dragState.originDot.cy) * pageAspect;
      const dist = Math.hypot(dx, dy);
      const nextRadius = Math.max(0.008, Math.min(0.22, dist));
      const updatedDot: HighlightDotAnnotation = {
        ...dragState.originDot,
        radius: nextRadius,
      };
      setDragState({ ...dragState, lastDot: updatedDot });
      onUpdateAnnotation(updatedDot, false);
      return;
    }

    if (dragState.mode === 'create_box' || dragState.mode === 'create_line') {
      setDragState({ ...dragState, curX: pt.x, curY: pt.y });
      return;
    }

    if (dragState.mode === 'create_draw' || dragState.mode === 'create_highlight_freehand') {
      const last = dragState.points[dragState.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.0035) {
        setDragState({
          ...dragState,
          points: [...dragState.points, pt],
        });
      }
    }
  };

  const handleStagePointerUp = () => {
    if (!dragState) return;
    setActiveGuides([]);

    if (dragState.mode === 'move_multi') {
      if (dragState.moved) {
        onUpdateAnnotations(dragState.lastAnns, true);
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'resize_handle' || dragState.mode === 'rotate_group') {
      onUpdateAnnotations(dragState.lastAnns, true);
      setDragState(null);
      return;
    }

    if (dragState.mode === 'marquee') {
      const x = Math.min(dragState.startX, dragState.curX);
      const y = Math.min(dragState.startY, dragState.curY);
      const width = Math.abs(dragState.curX - dragState.startX);
      const height = Math.abs(dragState.curY - dragState.startY);
      if (width > 0.012 && height > 0.012) {
        const picked = annotationsInMarquee(pageAnnotations, { x, y, width, height }, pageAspect);
        onSelectIds(picked);
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'resize_box_tr') {
      onUpdateAnnotation(dragState.lastAnn, true);
      setDragState(null);
      return;
    }

    if (dragState.mode === 'resize_line_end') {
      onUpdateAnnotation(dragState.lastLine, true);
      setDragState(null);
      return;
    }

    if (dragState.mode === 'resize_dot') {
      onUpdateAnnotation(dragState.lastDot, true);
      setDragState(null);
      return;
    }

    if (dragState.mode === 'create_box') {
      const x = Math.min(dragState.startX, dragState.curX);
      const y = Math.min(dragState.startY, dragState.curY);
      const width = Math.abs(dragState.curX - dragState.startX);
      const height = Math.abs(dragState.curY - dragState.startY);
      if (width > 0.015 && height > 0.01) {
        const id = `box-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const isHighlight = dragState.kind === 'highlight';
        const isRedact = dragState.kind === 'redact';
        const ann: BoxAnnotation = {
          id,
          pageIndex,
          kind: dragState.kind,
          shape: dragState.highlightShape,
          x,
          y,
          width,
          height,
          color: isHighlight
            ? toolSettings.highlightColor
            : isRedact
              ? '#09090B'
              : toolSettings.color,
          opacity: isHighlight ? 0.36 : isRedact ? 1 : toolSettings.opacity,
          strokeWidth: isHighlight || isRedact ? 0 : toolSettings.strokeWidth,
          fillOpacity: isHighlight ? 0.36 : isRedact ? 1 : 0,
        };
        onAddAnnotation(ann);
        onSelectIds([id]);
        onAutoSelectTool?.();
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'create_line') {
      const dist = Math.hypot(dragState.curX - dragState.startX, dragState.curY - dragState.startY);
      if (dist > 0.015) {
        const id = `${dragState.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const lineAnn: LineAnnotation | ArrowAnnotation = {
          id,
          pageIndex,
          kind: dragState.kind,
          x1: dragState.startX,
          y1: dragState.startY,
          x2: dragState.curX,
          y2: dragState.curY,
          color: toolSettings.color,
          strokeWidth: toolSettings.strokeWidth,
        };
        onAddAnnotation(lineAnn);
        onSelectIds([id]);
        onAutoSelectTool?.();
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'create_draw') {
      if (dragState.points.length >= 2) {
        const id = `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const drawAnn: DrawAnnotation = {
          id,
          pageIndex,
          kind: 'draw',
          points: dragState.points,
          color: toolSettings.color,
          strokeWidth: toolSettings.strokeWidth,
          opacity: toolSettings.opacity,
        };
        onAddAnnotation(drawAnn);
        onSelectIds([id]);
      }
      setDragState(null);
      return;
    }

    if (dragState.mode === 'create_highlight_freehand') {
      const classified = classifyAndRefineFreehandHighlight(dragState.points, pageAspect);
      if (classified.outcome === 'dot') {
        const id = `hl-dot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const initialRadius = Math.max(
          0.012,
          Math.min(0.08, (toolSettings.highlightStrokeWidth * 0.65) / 595)
        );
        const dotAnn: HighlightDotAnnotation = {
          id,
          pageIndex,
          kind: 'highlight_dot',
          cx: classified.cx,
          cy: classified.cy,
          radius: initialRadius,
          color: toolSettings.highlightColor,
          opacity: 0.4,
        };
        onAddAnnotation(dotAnn);
        onSelectIds([id]);
      } else if (classified.outcome === 'line') {
        const id = `hl-line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const strokeAnn: HighlightStrokeAnnotation = {
          id,
          pageIndex,
          kind: 'highlight_stroke',
          points: [classified.start, classified.end],
          color: toolSettings.highlightColor,
          strokeWidth: toolSettings.highlightStrokeWidth,
          opacity: 0.38,
          straightened: true,
        };
        onAddAnnotation(strokeAnn);
        onSelectIds([id]);
      } else {
        const id = `hl-free-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const strokeAnn: HighlightStrokeAnnotation = {
          id,
          pageIndex,
          kind: 'highlight_stroke',
          points: classified.points,
          color: toolSettings.highlightColor,
          strokeWidth: toolSettings.highlightStrokeWidth,
          opacity: 0.38,
          straightened: false,
        };
        onAddAnnotation(strokeAnn);
        onSelectIds([id]);
      }
      setDragState(null);
    }
  };

  const startResizeDot = (e: React.PointerEvent, dot: HighlightDotAnnotation) => {
    if (dot.locked) return;
    e.stopPropagation();
    onSelectIds([dot.id]);
    stageRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'resize_dot',
      annId: dot.id,
      originDot: dot,
      lastDot: dot,
    });
  };

  const startResizeBoxTopRight = (e: React.PointerEvent, ann: BoxAnnotation) => {
    if (ann.locked) return;
    e.stopPropagation();
    onSelectIds([ann.id]);
    const pt = toNormalized(e.clientX, e.clientY);
    stageRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'resize_box_tr',
      annId: ann.id,
      startNormX: pt.x,
      startNormY: pt.y,
      originAnn: ann,
      lastAnn: ann,
    });
  };

  const startResizeLineEnd = (
    e: React.PointerEvent,
    line: LineAnnotation | ArrowAnnotation,
    endKey: 'p1' | 'p2'
  ) => {
    if (line.locked) return;
    e.stopPropagation();
    onSelectIds([line.id]);
    stageRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'resize_line_end',
      annId: line.id,
      endKey,
      originLine: line,
      lastLine: line,
    });
  };

  const startUniversalHandleResize = (e: React.PointerEvent, handle: ResizeHandle) => {
    e.stopPropagation();
    const unlocked = selectedPageAnns.filter((a) => !a.locked);
    if (unlocked.length === 0) return;
    const originGroupBounds = getSelectionGroupBounds(unlocked, pageAspect);
    if (!originGroupBounds) return;
    const pt = toNormalized(e.clientX, e.clientY);
    stageRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'resize_handle',
      handle,
      startNormX: pt.x,
      startNormY: pt.y,
      isSingle: unlocked.length === 1,
      originAnns: unlocked,
      originGroupBounds,
      lastAnns: unlocked,
    });
  };

  const startUniversalRotate = (e: React.PointerEvent) => {
    e.stopPropagation();
    const unlocked = selectedPageAnns.filter((a) => !a.locked);
    if (unlocked.length === 0 || !selectionBounds || !stageRef.current) return;
    const stageRect = stageRef.current.getBoundingClientRect();
    const centerPx = {
      x: stageRect.left + selectionBounds.cx * stageRect.width,
      y: stageRect.top + selectionBounds.cy * stageRect.height,
    };
    const startPointerAngleDeg =
      (Math.atan2(e.clientY - centerPx.y, e.clientX - centerPx.x) * 180) / Math.PI;
    stageRef.current.setPointerCapture(e.pointerId);
    setDragState({
      mode: 'rotate_group',
      centerPx,
      centerNorm: { x: selectionBounds.cx, y: selectionBounds.cy },
      startPointerAngleDeg,
      isSingle: unlocked.length === 1,
      originAnns: unlocked,
      lastAnns: unlocked,
      liveAngleDeg: unlocked.length === 1 ? (unlocked[0].rotation ?? 0) : 0,
    });
  };

  const cursorClass =
    activeTool === 'select'
      ? 'cursor-default'
      : activeTool === 'text'
        ? 'cursor-text'
        : 'cursor-crosshair';

  return (
    <motion.div
      key={`page-${pageIndex}`}
      initial={{ opacity: 0.72, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="relative mx-auto rounded-[6px] shadow-[0_10px_32px_-8px_rgba(15,23,42,0.18),0_2px_6px_-1px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_44px_-10px_rgba(0,0,0,0.62)] ring-1 ring-slate-900/10 dark:ring-white/10 bg-white overflow-visible select-none"
      style={{ width: pageSize.width, height: pageSize.height }}
    >
      {/* Clipped Page Content Layer (PDF canvas + drawings + shapes) */}
      <div className="relative w-full h-full rounded-[6px] overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="pdf-page-canvas"
          aria-label={`Pagina ${pageIndex + 1} del documento PDF`}
          className="block w-full h-full pointer-events-none"
        />

        {rendering && (
          <div className="absolute inset-0 bg-white/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-600 px-3 py-1.5 rounded-xl bg-white/90 shadow-sm">
              Rendering pagina...
            </span>
          </div>
        )}

        {renderError && (
          <div className="absolute inset-0 bg-rose-50/90 flex items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-rose-700">{renderError}</p>
          </div>
        )}

        {/* Interactive Annotation & Vector Layer */}
        <div
          ref={stageRef}
          data-pdf-layer="bg"
          data-testid="pdf-annotation-layer"
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          className={`absolute inset-0 touch-none ${cursorClass}`}
        >
          {/* Unified Z-Order Rendering Pass across ALL annotation kinds */}
          {pageAnnotations.map((ann, zIdx) => {
            const zIndex = zIdx + 1;
            const isSelected = selectedSet.has(ann.id);
            const rot = ann.rotation ?? 0;

            if (ann.kind === 'highlight_stroke') {
              const bounds = rot ? getAnnotationBounds(ann, pageAspect) : null;
              const rotTransform =
                rot && bounds
                  ? `rotate(${rot} ${(bounds.cx * pageSize.width).toFixed(1)} ${(
                      bounds.cy * pageSize.height
                    ).toFixed(1)})`
                  : undefined;
              const d = ann.points
                .map(
                  (p, i) =>
                    `${i === 0 ? 'M' : 'L'} ${(p.x * pageSize.width).toFixed(1)} ${(
                      p.y * pageSize.height
                    ).toFixed(1)}`
                )
                .join(' ');
              return (
                <svg
                  key={ann.id}
                  data-testid="element-highlight-stroke"
                  style={{ zIndex, mixBlendMode: 'multiply' }}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                >
                  <g transform={rotTransform}>
                    <path
                      d={d}
                      fill="none"
                      stroke={ann.color}
                      strokeWidth={ann.strokeWidth * zoom}
                      strokeOpacity={ann.opacity}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isSelected && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#007AFF"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(18, ann.strokeWidth * zoom + 12)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents={activeTool === 'select' ? 'stroke' : 'none'}
                      className={ann.locked ? 'cursor-not-allowed' : 'cursor-move'}
                      onPointerDown={(e) => beginMoveSelection(e, ann)}
                    />
                  </g>
                </svg>
              );
            }

            if (ann.kind === 'draw') {
              const bounds = rot ? getAnnotationBounds(ann, pageAspect) : null;
              const rotTransform =
                rot && bounds
                  ? `rotate(${rot} ${(bounds.cx * pageSize.width).toFixed(1)} ${(
                      bounds.cy * pageSize.height
                    ).toFixed(1)})`
                  : undefined;
              const d = ann.points
                .map(
                  (p, i) =>
                    `${i === 0 ? 'M' : 'L'} ${(p.x * pageSize.width).toFixed(1)} ${(
                      p.y * pageSize.height
                    ).toFixed(1)}`
                )
                .join(' ');
              return (
                <svg
                  key={ann.id}
                  data-testid="element-draw"
                  style={{ zIndex }}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                >
                  <g transform={rotTransform}>
                    <path
                      d={d}
                      fill="none"
                      stroke={ann.color}
                      strokeWidth={ann.strokeWidth * zoom}
                      strokeOpacity={ann.opacity}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {isSelected && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#007AFF"
                        strokeWidth={ann.strokeWidth * zoom + 4}
                        strokeOpacity={0.28}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(18, ann.strokeWidth * zoom + 12)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents={activeTool === 'select' ? 'stroke' : 'none'}
                      className={ann.locked ? 'cursor-not-allowed' : 'cursor-move'}
                      onPointerDown={(e) => beginMoveSelection(e, ann)}
                    />
                  </g>
                </svg>
              );
            }

            if (ann.kind === 'line' || ann.kind === 'arrow') {
              const bounds = rot ? getAnnotationBounds(ann, pageAspect) : null;
              const rotTransform =
                rot && bounds
                  ? `rotate(${rot} ${(bounds.cx * pageSize.width).toFixed(1)} ${(
                      bounds.cy * pageSize.height
                    ).toFixed(1)})`
                  : undefined;
              const x1 = ann.x1 * pageSize.width;
              const y1 = ann.y1 * pageSize.height;
              const x2 = ann.x2 * pageSize.width;
              const y2 = ann.y2 * pageSize.height;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy);

              const showBubble =
                !ann.locked &&
                selectedIds.length <= 1 &&
                activeTool === 'select' &&
                hoveredShapeId === ann.id &&
                !isSelected;
              const useP1 = ann.x1 - ann.y1 >= ann.x2 - ann.y2;
              const handleX = useP1 ? ann.x1 : ann.x2;
              const handleY = useP1 ? ann.y1 : ann.y2;

              let arrowPoly: string | null = null;
              let shaftEndX = x2;
              let shaftEndY = y2;
              if (ann.kind === 'arrow' && len >= 2) {
                const ux = dx / len;
                const uy = dy / len;
                const headLen = Math.max(10, Math.min(24, ann.strokeWidth * 4.2 * zoom));
                const halfW = headLen * 0.48;
                const bx = x2 - ux * headLen;
                const by = y2 - uy * headLen;
                const lx = bx - uy * halfW;
                const ly = by + ux * halfW;
                const rx = bx + uy * halfW;
                const ry = by - ux * halfW;
                shaftEndX = x2 - ux * (headLen * 0.72);
                shaftEndY = y2 - uy * (headLen * 0.72);
                arrowPoly = `${x2.toFixed(1)},${y2.toFixed(1)} ${lx.toFixed(1)},${ly.toFixed(1)} ${rx.toFixed(1)},${ry.toFixed(1)}`;
              }

              return (
                <React.Fragment key={ann.id}>
                  <svg
                    data-testid={`element-${ann.kind}`}
                    style={{ zIndex }}
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                  >
                    <g transform={rotTransform}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={ann.kind === 'arrow' ? shaftEndX : x2}
                        y2={ann.kind === 'arrow' ? shaftEndY : y2}
                        stroke={ann.color}
                        strokeWidth={ann.strokeWidth * zoom}
                        strokeLinecap="round"
                      />
                      {arrowPoly && <polygon points={arrowPoly} fill={ann.color} />}
                      {isSelected && (
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#007AFF"
                          strokeWidth={ann.strokeWidth * zoom + 5}
                          strokeOpacity={0.26}
                          strokeLinecap="round"
                        />
                      )}
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="transparent"
                        strokeWidth={Math.max(18, ann.strokeWidth * zoom + 14)}
                        strokeLinecap="round"
                        pointerEvents={activeTool === 'select' ? 'stroke' : 'none'}
                        className={ann.locked ? 'cursor-not-allowed' : 'cursor-move'}
                        onPointerEnter={() => setHoveredShapeId(ann.id)}
                        onPointerLeave={() =>
                          setHoveredShapeId((cur) => (cur === ann.id ? null : cur))
                        }
                        onPointerDown={(e) => beginMoveSelection(e, ann)}
                      />
                    </g>
                  </svg>
                  {showBubble && (
                    <div
                      style={{
                        zIndex: zIndex + 1,
                        left: `${handleX * 100}%`,
                        top: `${handleY * 100}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      onPointerEnter={() => setHoveredShapeId(ann.id)}
                      onPointerLeave={() =>
                        setHoveredShapeId((cur) => (cur === ann.id ? null : cur))
                      }
                      className="absolute pointer-events-none"
                    >
                      <ResizeBubble
                        visible
                        testId="line-resize-bubble"
                        ariaLabel={
                          ann.kind === 'arrow' ? 'Ridimensiona freccia' : 'Ridimensiona linea'
                        }
                        onPointerDown={(e) =>
                          startResizeLineEnd(e, ann, useP1 ? 'p1' : 'p2')
                        }
                        style={{ position: 'relative' }}
                        className=""
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            }

            if (ann.kind === 'highlight_dot') {
              const showBubble =
                !ann.locked &&
                selectedIds.length <= 1 &&
                hoveredShapeId === ann.id &&
                !isSelected;
              const diameterPx = Math.max(12, ann.radius * 2 * pageSize.width);
              const leftPx = ann.cx * pageSize.width - diameterPx / 2;
              const topPx = ann.cy * pageSize.height - diameterPx / 2;

              return (
                <div
                  key={ann.id}
                  data-testid="highlight-dot"
                  onPointerEnter={() => setHoveredShapeId(ann.id)}
                  onPointerLeave={() =>
                    setHoveredShapeId((cur) => (cur === ann.id ? null : cur))
                  }
                  onPointerDown={(e) => {
                    if (activeTool === 'select') {
                      beginMoveSelection(e, ann);
                    } else {
                      e.stopPropagation();
                      onSelectIds([ann.id]);
                    }
                  }}
                  style={{
                    zIndex,
                    left: `${leftPx}px`,
                    top: `${topPx}px`,
                    width: `${diameterPx}px`,
                    height: `${diameterPx}px`,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                    transformOrigin: 'center',
                  }}
                  className={`group absolute pointer-events-auto ${
                    activeTool === 'select'
                      ? ann.locked
                        ? 'cursor-not-allowed'
                        : 'cursor-move'
                      : 'cursor-pointer'
                  }`}
                >
                  <div
                    style={{
                      backgroundColor: ann.color,
                      opacity: ann.opacity,
                      mixBlendMode: 'multiply',
                    }}
                    className={`w-full h-full rounded-full transition-shadow ${
                      isSelected && activeTool !== 'select'
                        ? 'ring-2 ring-blue-500 ring-offset-1'
                        : ''
                    }`}
                  />

                  <ResizeBubble
                    visible={showBubble}
                    testId="dot-resize-bubble"
                    ariaLabel="Ridimensiona punto evidenziatore"
                    onPointerDown={(e) => startResizeDot(e, ann)}
                    className={
                      isSelected && activeTool === 'select'
                        ? '-top-8 -right-8'
                        : '-top-3.5 -right-3.5'
                    }
                  />
                </div>
              );
            }

            if (
              ann.kind === 'highlight' ||
              ann.kind === 'rect' ||
              ann.kind === 'circle' ||
              ann.kind === 'redact'
            ) {
              const borderRadius =
                ann.kind === 'circle'
                  ? '9999px'
                  : ann.kind === 'highlight'
                    ? ann.shape === 'rounded'
                      ? '14px'
                      : '0px'
                    : '2px';
              const showBubble =
                !ann.locked &&
                selectedIds.length <= 1 &&
                activeTool === 'select' &&
                hoveredShapeId === ann.id &&
                !isSelected;
              const isEllipse = ann.kind === 'circle';
              const resizeLabel =
                ann.kind === 'circle'
                  ? 'Ridimensiona ellisse o cerchio'
                  : ann.kind === 'rect'
                    ? 'Ridimensiona rettangolo o quadrato'
                    : ann.kind === 'highlight'
                      ? ann.shape === 'rounded'
                        ? 'Ridimensiona evidenziatore rotondo'
                        : 'Ridimensiona evidenziatore quadrato'
                      : 'Ridimensiona oscuramento';

              const rgbVal =
                ann.kind === 'rect' || ann.kind === 'circle' ? hexToRgb01(ann.color) : null;
              const r255 = rgbVal ? Math.round(rgbVal.r * 255) : 0;
              const g255 = rgbVal ? Math.round(rgbVal.g * 255) : 0;
              const b255 = rgbVal ? Math.round(rgbVal.b * 255) : 0;

              return (
                <div
                  key={ann.id}
                  data-testid={`shape-${ann.kind}`}
                  onPointerEnter={() => setHoveredShapeId(ann.id)}
                  onPointerLeave={() =>
                    setHoveredShapeId((cur) => (cur === ann.id ? null : cur))
                  }
                  onPointerDown={(e) => beginMoveSelection(e, ann)}
                  style={{
                    zIndex,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${ann.width * 100}%`,
                    height: `${ann.height * 100}%`,
                    borderRadius,
                    backgroundColor:
                      ann.kind === 'redact'
                        ? '#09090B'
                        : ann.kind === 'highlight'
                          ? ann.color
                          : ann.fillOpacity > 0
                            ? `rgba(${r255}, ${g255}, ${b255}, ${ann.fillOpacity})`
                            : 'transparent',
                    opacity: ann.kind === 'highlight' ? ann.opacity : 1,
                    mixBlendMode: ann.kind === 'highlight' ? 'multiply' : 'normal',
                    border:
                      ann.kind === 'rect' || ann.kind === 'circle'
                        ? `${Math.max(1, ann.strokeWidth * zoom)}px solid rgba(${r255}, ${g255}, ${b255}, ${ann.opacity})`
                        : undefined,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                    transformOrigin: 'center',
                  }}
                  className={`absolute ${
                    activeTool === 'select'
                      ? ann.locked
                        ? 'pointer-events-auto cursor-not-allowed'
                        : 'pointer-events-auto cursor-move'
                      : 'pointer-events-none'
                  } ${
                    isSelected && activeTool !== 'select'
                      ? 'ring-2 ring-blue-500 ring-offset-1'
                      : ''
                  }`}
                >
                  <ResizeBubble
                    visible={showBubble}
                    testId="shape-resize-bubble"
                    ariaLabel={resizeLabel}
                    onPointerDown={(e) => startResizeBoxTopRight(e, ann)}
                    style={
                      isEllipse
                        ? {
                            top: '7%',
                            right: '7%',
                            transform: 'translate(50%, -50%)',
                          }
                        : undefined
                    }
                    className={isEllipse ? '' : '-top-3.5 -right-3.5'}
                  />
                </div>
              );
            }

            if (ann.kind === 'signature' || ann.kind === 'image') {
              return (
                <div
                  key={ann.id}
                  data-testid={`element-${ann.kind}`}
                  onPointerDown={(e) => beginMoveSelection(e, ann)}
                  style={{
                    zIndex,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${ann.width * 100}%`,
                    height: `${ann.height * 100}%`,
                    opacity: ann.kind === 'image' ? ann.opacity : 1,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                    transformOrigin: 'center',
                  }}
                  className={`absolute ${
                    activeTool === 'select'
                      ? ann.locked
                        ? 'pointer-events-auto cursor-not-allowed'
                        : 'pointer-events-auto cursor-move'
                      : 'pointer-events-none'
                  } ${isSelected ? 'bg-blue-500/5 rounded-lg' : ''}`}
                >
                  <img
                    src={ann.dataUrl}
                    alt={ann.label}
                    className="w-full h-full object-fill pointer-events-none rounded-sm"
                  />
                </div>
              );
            }

            if (ann.kind === 'text') {
              const isEditing = editingTextId === ann.id;
              const cssFont =
                ann.fontFamily === 'TimesRoman'
                  ? 'Georgia, "Times New Roman", serif'
                  : ann.fontFamily === 'Courier'
                    ? '"JetBrains Mono", monospace'
                    : '"Plus Jakarta Sans", Helvetica, Arial, sans-serif';
              const effectivePt = computeEffectiveTextFontSize(ann, 595, 842);
              return (
                <div
                  key={ann.id}
                  data-testid="element-text"
                  onPointerDown={(e) => {
                    if (activeTool === 'text') {
                      if (ann.locked) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectIds([ann.id]);
                      textEditHistoryCommittedRef.current = false;
                      setEditingTextId(ann.id);
                      return;
                    }
                    beginMoveSelection(e, ann);
                  }}
                  onDoubleClick={(e) => {
                    if (ann.locked) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectIds([ann.id]);
                    textEditHistoryCommittedRef.current = false;
                    setEditingTextId(ann.id);
                  }}
                  style={{
                    zIndex,
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    width: `${ann.width * 100}%`,
                    height: `${ann.height * 100}%`,
                    transform: rot ? `rotate(${rot}deg)` : undefined,
                    transformOrigin: 'center',
                  }}
                  className={`absolute rounded-md transition-shadow ${
                    isEditing ? 'overflow-visible' : 'overflow-hidden'
                  } ${
                    activeTool === 'select' || activeTool === 'text' || isEditing
                      ? ann.locked
                        ? 'pointer-events-auto cursor-not-allowed'
                        : activeTool === 'text'
                          ? 'pointer-events-auto cursor-text'
                          : 'pointer-events-auto cursor-move'
                      : 'pointer-events-none'
                  } ${
                    isSelected
                      ? 'bg-blue-500/5'
                      : 'hover:ring-1 hover:ring-blue-400/50'
                  }`}
                >
                  {isEditing ? (
                    <textarea
                      ref={textInputRef}
                      autoFocus
                      value={ann.text}
                      aria-label="Modifica testo annotazione"
                      onChange={(e) => {
                        if (!textEditHistoryCommittedRef.current) {
                          onBeginEditSession?.();
                          textEditHistoryCommittedRef.current = true;
                        }
                        onUpdateAnnotation({ ...ann, text: e.target.value }, false);
                      }}
                      onBlur={() => {
                        textEditHistoryCommittedRef.current = false;
                        setEditingTextId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          textEditHistoryCommittedRef.current = false;
                          setEditingTextId(null);
                        }
                      }}
                      style={{
                        fontFamily: cssFont,
                        fontSize: `${effectivePt * zoom}px`,
                        color: ann.color,
                        fontWeight: ann.bold ? 700 : 400,
                        fontStyle: ann.italic ? 'italic' : 'normal',
                        lineHeight: 1.25,
                      }}
                      className="w-full h-full min-h-[28px] bg-white/90 rounded-md p-1 resize-none focus:outline-none text-slate-900 shadow-sm ring-1 ring-blue-500/50"
                    />
                  ) : (
                    <div
                      style={{
                        fontFamily: cssFont,
                        fontSize: `${effectivePt * zoom}px`,
                        color: ann.color,
                        fontWeight: ann.bold ? 700 : 400,
                        fontStyle: ann.italic ? 'italic' : 'normal',
                        lineHeight: 1.25,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                      className="p-0.5 w-full h-full"
                    >
                      {ann.text}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}

          {/* Live drawing previews above annotations */}
          {(dragState?.mode === 'create_draw' ||
            dragState?.mode === 'create_highlight_freehand' ||
            dragState?.mode === 'create_line') && (
            <svg
              style={{ zIndex: pageAnnotations.length + 10 }}
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
            >
              {dragState.mode === 'create_draw' && dragState.points.length > 1 && (
                <path
                  d={dragState.points
                    .map(
                      (p, i) =>
                        `${i === 0 ? 'M' : 'L'} ${(p.x * pageSize.width).toFixed(1)} ${(
                          p.y * pageSize.height
                        ).toFixed(1)}`
                    )
                    .join(' ')}
                  fill="none"
                  stroke={toolSettings.color}
                  strokeWidth={toolSettings.strokeWidth * zoom}
                  strokeOpacity={toolSettings.opacity}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {dragState.mode === 'create_highlight_freehand' &&
                dragState.points.length > 1 && (
                  <path
                    d={dragState.points
                      .map(
                        (p, i) =>
                          `${i === 0 ? 'M' : 'L'} ${(p.x * pageSize.width).toFixed(1)} ${(
                            p.y * pageSize.height
                          ).toFixed(1)}`
                      )
                      .join(' ')}
                    fill="none"
                    stroke={toolSettings.highlightColor}
                    strokeWidth={toolSettings.highlightStrokeWidth * zoom}
                    strokeOpacity={0.38}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ mixBlendMode: 'multiply' }}
                  />
                )}

              {dragState.mode === 'create_line' && (
                <g>
                  <line
                    x1={dragState.startX * pageSize.width}
                    y1={dragState.startY * pageSize.height}
                    x2={dragState.curX * pageSize.width}
                    y2={dragState.curY * pageSize.height}
                    stroke={toolSettings.color}
                    strokeWidth={toolSettings.strokeWidth * zoom}
                    strokeLinecap="round"
                    strokeDasharray="4 3"
                  />
                  {dragState.kind === 'arrow' &&
                    (() => {
                      const x1 = dragState.startX * pageSize.width;
                      const y1 = dragState.startY * pageSize.height;
                      const x2 = dragState.curX * pageSize.width;
                      const y2 = dragState.curY * pageSize.height;
                      const len = Math.hypot(x2 - x1, y2 - y1);
                      if (len < 6) return null;
                      const ux = (x2 - x1) / len;
                      const uy = (y2 - y1) / len;
                      const hl = Math.max(10, Math.min(24, toolSettings.strokeWidth * 4.2 * zoom));
                      const hw = hl * 0.48;
                      const bx = x2 - ux * hl;
                      const by = y2 - uy * hl;
                      return (
                        <polygon
                          points={`${x2.toFixed(1)},${y2.toFixed(1)} ${(bx - uy * hw).toFixed(1)},${(
                            by +
                            ux * hw
                          ).toFixed(1)} ${(bx + uy * hw).toFixed(1)},${(by - ux * hw).toFixed(1)}`}
                          fill={toolSettings.color}
                        />
                      );
                    })()}
                </g>
              )}
            </svg>
          )}

          {/* Smart Alignment Guides */}
          {activeGuides.map((g, i) =>
            g.axis === 'x' ? (
              <div
                key={`gx-${i}`}
                data-testid="smart-guide"
                style={{ left: `${g.pos * 100}%`, zIndex: pageAnnotations.length + 12 }}
                className={`absolute top-0 bottom-0 w-px pointer-events-none ${
                  g.kind === 'center' ? 'bg-rose-500/85' : 'bg-blue-500/85'
                }`}
              />
            ) : (
              <div
                key={`gy-${i}`}
                data-testid="smart-guide"
                style={{ top: `${g.pos * 100}%`, zIndex: pageAnnotations.length + 12 }}
                className={`absolute left-0 right-0 h-px pointer-events-none ${
                  g.kind === 'center' ? 'bg-rose-500/85' : 'bg-blue-500/85'
                }`}
              />
            )
          )}

          {/* Marquee Multi-Selection Rectangle */}
          {dragState?.mode === 'marquee' && (
            <div
              data-testid="marquee-box"
              style={{
                zIndex: pageAnnotations.length + 15,
                left: `${Math.min(dragState.startX, dragState.curX) * 100}%`,
                top: `${Math.min(dragState.startY, dragState.curY) * 100}%`,
                width: `${Math.abs(dragState.curX - dragState.startX) * 100}%`,
                height: `${Math.abs(dragState.curY - dragState.startY) * 100}%`,
              }}
              className="absolute border border-blue-500 bg-blue-500/12 rounded-[3px] pointer-events-none"
            />
          )}

          {/* Rubber-band box preview while dragging */}
          {dragState?.mode === 'create_box' && (
            <div
              style={{
                zIndex: pageAnnotations.length + 10,
                left: `${Math.min(dragState.startX, dragState.curX) * 100}%`,
                top: `${Math.min(dragState.startY, dragState.curY) * 100}%`,
                width: `${Math.abs(dragState.curX - dragState.startX) * 100}%`,
                height: `${Math.abs(dragState.curY - dragState.startY) * 100}%`,
                borderRadius:
                  dragState.kind === 'circle'
                    ? '9999px'
                    : dragState.kind === 'highlight'
                      ? dragState.highlightShape === 'rounded'
                        ? '14px'
                        : '0px'
                      : '4px',
                backgroundColor:
                  dragState.kind === 'highlight'
                    ? toolSettings.highlightColor
                    : dragState.kind === 'redact'
                      ? '#09090B'
                      : 'transparent',
                opacity: dragState.kind === 'highlight' ? 0.36 : 0.85,
                border:
                  dragState.kind === 'rect' || dragState.kind === 'circle'
                    ? `2px dashed ${toolSettings.color}`
                    : undefined,
              }}
              className="absolute pointer-events-none"
            />
          )}
        </div>
      </div>

      {/* Universal Selection Bounding Box (Resize Handles + Rotation Knob) — ALWAYS visible when an element is selected */}
      {selectionBounds && !editingTextId && (() => {
        const isSingleUnrotatedLine =
          selectedPageAnns.length === 1 &&
          (selectedPageAnns[0].kind === 'line' || selectedPageAnns[0].kind === 'arrow') &&
          !selectedPageAnns[0].rotation;
        const widthPx = selectionBounds.width * pageSize.width;
        const heightPx = selectionBounds.height * pageSize.height;
        const isCompact = widthPx < 56 || heightPx < 48;
        const visibleHandles = isSingleUnrotatedLine
          ? []
          : isCompact
            ? HANDLES.filter((h) => h.id === 'nw' || h.id === 'ne' || h.id === 'se' || h.id === 'sw')
            : HANDLES;

        return (
          <div
            data-testid="selection-bounding-box"
            style={{
              zIndex: pageAnnotations.length + 20,
              left: `${selectionBounds.x * 100}%`,
              top: `${selectionBounds.y * 100}%`,
              width: `${selectionBounds.width * 100}%`,
              height: `${selectionBounds.height * 100}%`,
              transform: selectionRotation ? `rotate(${selectionRotation}deg)` : undefined,
              transformOrigin: 'center',
            }}
            className={`absolute pointer-events-none rounded-[4px] ${
              isSingleUnrotatedLine
                ? 'border border-blue-400/50 border-dashed'
                : anySelectedLocked
                  ? 'border-[1.5px] border-amber-500/80 border-dashed'
                  : 'border-[1.75px] border-blue-500/95'
            }`}
          >
            {anySelectedLocked ? (
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow whitespace-nowrap">
                <Lock className="w-3 h-3" />
                Bloccato
              </div>
            ) : (
              <>
                {/* Large, clear Rotation Stem + Knob */}
                <div className="absolute -top-11 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                  <button
                    type="button"
                    data-testid="rotate-handle"
                    title="Trascina per ruotare"
                    aria-label="Ruota elemento selezionato"
                    onPointerDown={startUniversalRotate}
                    className="pointer-events-auto w-7 h-7 rounded-full liquid-glass-marble text-blue-600 dark:text-blue-300 flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-[1.5px] h-4 bg-blue-500/75" />
                </div>

                {dragState?.mode === 'rotate_group' && (
                  <div className="absolute -top-[72px] left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-slate-900/90 text-white text-[11px] font-mono shadow-md whitespace-nowrap">
                    {Math.round(dragState.liveAngleDeg)}°
                  </div>
                )}

                {/* Accessible Resize Handles */}
                {visibleHandles.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    data-testid={`resize-handle-${h.id}`}
                    title="Trascina per ridimensionare"
                    aria-label={`Ridimensiona lato ${h.id}`}
                    onPointerDown={(e) => startUniversalHandleResize(e, h.id)}
                    className={`pointer-events-auto absolute ${h.posClass} w-4 h-4 -m-[1px] rounded-full bg-white border-[2.5px] border-blue-600 shadow hover:scale-125 transition-transform ${h.cursor}`}
                  />
                ))}
              </>
            )}
          </div>
        );
      })()}

      {/* Direct Endpoint Handles when single unrotated Line or Arrow is selected */}
      {selectedPageAnns.length === 1 &&
        (selectedPageAnns[0].kind === 'line' || selectedPageAnns[0].kind === 'arrow') &&
        !selectedPageAnns[0].locked &&
        !selectedPageAnns[0].rotation &&
        (() => {
          const ln = selectedPageAnns[0];
          return (
            <>
              <button
                type="button"
                data-testid="line-end-p1"
                title="Trascina per spostare l'inizio"
                aria-label="Sposta punto iniziale"
                onPointerDown={(e) => startResizeLineEnd(e, ln, 'p1')}
                style={{
                  zIndex: pageAnnotations.length + 25,
                  left: `${ln.x1 * 100}%`,
                  top: `${ln.y1 * 100}%`,
                }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-crosshair hover:scale-125 transition-transform"
              />
              <button
                type="button"
                data-testid="line-end-p2"
                title="Trascina per spostare la fine"
                aria-label="Sposta punto finale"
                onPointerDown={(e) => startResizeLineEnd(e, ln, 'p2')}
                style={{
                  zIndex: pageAnnotations.length + 25,
                  left: `${ln.x2 * 100}%`,
                  top: `${ln.y2 * 100}%`,
                }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow cursor-crosshair hover:scale-125 transition-transform"
              />
            </>
          );
        })()}

      {/* Overlapping Objects Quick Layer Switcher */}
      {activeTool === 'select' && overlapHits && overlapHits.hits.length > 1 && (
        <div
          data-testid="overlap-picker"
          style={{
            zIndex: pageAnnotations.length + 30,
            left: `${Math.min(78, Math.max(4, overlapHits.pt.x * 100))}%`,
            top: `${Math.max(4, overlapHits.pt.y * 100)}%`,
          }}
          className="absolute -translate-y-full -mt-2 liquid-glass-surface rounded-xl p-1.5 shadow-lg flex flex-col gap-0.5 min-w-[165px]"
        >
          <div className="px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-300 inline-flex items-center gap-1">
            <Layers className="w-3 h-3 text-blue-600" />
            Sovrapposti ({overlapHits.hits.length})
          </div>
          {overlapHits.hits.slice(0, 5).map((hit) => {
            const active = selectedSet.has(hit.id);
            return (
              <button
                key={hit.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectIds(expandIdsWithGroup(hit.id, true));
                  setOverlapHits(null);
                }}
                className={`px-2 py-1 rounded-xl text-left text-[11px] font-medium truncate transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {getAnnotationSummary(hit)}
              </button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
};
