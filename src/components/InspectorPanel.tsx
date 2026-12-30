import React from 'react';
import { motion } from 'motion/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  ClipboardCopy,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Group,
  Lock,
  Minus,
  PenTool,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Type,
  Ungroup,
  Unlock,
  X,
} from 'lucide-react';
import type {
  EditorTool,
  PdfAnnotation,
  PdfFontFamily,
  PdfPageMeta,
  ToolStyleSettings,
} from '../types/pdf';
import {
  getAnnotationBounds,
  normalizeAngleDeg,
  setAnnotationBounds,
  type AlignMode,
  type DistributeAxis,
  type ZOrderAction,
} from '../utils/objectTransform';
import { getAnnotationSummary } from '../utils/pdfEngine';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

const INK_SWATCHES = [
  '#0F172A',
  '#007AFF',
  '#DC2626',
  '#16A34A',
  '#D97706',
  '#7C3AED',
];

const HIGHLIGHT_SWATCHES = ['#FDE047', '#7DD3FC', '#86EFAC', '#FDA4AF'];
const ROTATE_PRESETS = [0, 90, 180, 270];

interface InspectorPanelProps {
  activeTool: EditorTool;
  toolSettings: ToolStyleSettings;
  selectedAnns: PdfAnnotation[];
  currentPageMeta: PdfPageMeta | null;
  totalPages: number;
  addPageNumbers: boolean;
  constrainToPage: boolean;
  snapEnabled: boolean;
  snapRotation: boolean;
  onTogglePageNumbers: (next: boolean) => void;
  onToggleConstrainToPage: (next: boolean) => void;
  onToggleSnapEnabled: (next: boolean) => void;
  onToggleSnapRotation: (next: boolean) => void;
  onChangeToolSettings: (patch: Partial<ToolStyleSettings>) => void;
  onUpdateAnnotation: (ann: PdfAnnotation, pushHistory?: boolean) => void;
  onCopySelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onDeselectAll: () => void;
  onAlignSelected: (mode: AlignMode) => void;
  onDistributeSelected: (axis: DistributeAxis) => void;
  onToggleGroupSelected: () => void;
  onRotateSelectedByPresets: (deg: number) => void;
  onScaleSelected: (factor: number) => void;
  onReorderZ: (ids: string[], action: ZOrderAction) => void;
  onRotatePage: (delta: number) => void;
  onDuplicatePage: () => void;
  onInsertBlankPage: () => void;
  onDeletePage: () => void;
  onOpenSignatureModal: () => void;
  onBeginEditSession?: () => void;
  isMobileDrawer?: boolean;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTool,
  toolSettings,
  selectedAnns,
  currentPageMeta,
  totalPages,
  addPageNumbers,
  constrainToPage,
  snapEnabled,
  snapRotation,
  onTogglePageNumbers,
  onToggleConstrainToPage,
  onToggleSnapEnabled,
  onToggleSnapRotation,
  onChangeToolSettings,
  onUpdateAnnotation,
  onCopySelected,
  onDuplicateSelected,
  onDeleteSelected,
  onDeselectAll,
  onAlignSelected,
  onDistributeSelected,
  onToggleGroupSelected,
  onRotateSelectedByPresets,
  onScaleSelected,
  onReorderZ,
  onRotatePage,
  onDuplicatePage,
  onInsertBlankPage,
  onDeletePage,
  onOpenSignatureModal,
  onBeginEditSession,
  isMobileDrawer = false,
  sampleProviderRef,
}) => {
  const singleAnn = selectedAnns.length === 1 ? selectedAnns[0] : null;
  const isMulti = selectedAnns.length > 1;
  const allGrouped =
    selectedAnns.length > 1 &&
    Boolean(selectedAnns[0].groupId) &&
    selectedAnns.every((a) => a.groupId === selectedAnns[0].groupId);

  const pageAspect = currentPageMeta
    ? currentPageMeta.heightPt / Math.max(1, currentPageMeta.widthPt)
    : 1.414;

  const showColorSwatches = singleAnn
    ? singleAnn.kind !== 'signature' &&
      singleAnn.kind !== 'redact' &&
      singleAnn.kind !== 'image'
    : activeTool !== 'select' &&
      activeTool !== 'signature' &&
      activeTool !== 'redact' &&
      activeTool !== 'image';

  const isHighlightMode = singleAnn
    ? singleAnn.kind === 'highlight' ||
      singleAnn.kind === 'highlight_dot' ||
      singleAnn.kind === 'highlight_stroke'
    : activeTool === 'highlight';

  const swatches = isHighlightMode ? HIGHLIGHT_SWATCHES : INK_SWATCHES;
  const activeColor = singleAnn
    ? 'color' in singleAnn
      ? singleAnn.color
      : toolSettings.color
    : isHighlightMode
      ? toolSettings.highlightColor
      : toolSettings.color;

  const singleBounds = singleAnn ? getAnnotationBounds(singleAnn, pageAspect) : null;
  const selectedIds = selectedAnns.map((a) => a.id);

  const updateSingleBoundField = (
    field: 'x' | 'y' | 'width' | 'height',
    pctVal: number
  ) => {
    if (!singleAnn || !singleBounds || singleAnn.locked || Number.isNaN(pctVal)) return;
    const clampedPct =
      field === 'width' || field === 'height'
        ? Math.max(2, Math.min(100, pctVal))
        : Math.max(-20, Math.min(100, pctVal));
    const norm = clampedPct / 100;
    const nextRect = {
      x: field === 'x' ? norm : singleBounds.x,
      y: field === 'y' ? norm : singleBounds.y,
      width: field === 'width' ? norm : singleBounds.width,
      height: field === 'height' ? norm : singleBounds.height,
    };
    onUpdateAnnotation(setAnnotationBounds(singleAnn, nextRect, pageAspect), true);
  };

  const wrapperClass = isMobileDrawer
    ? 'w-full h-full flex flex-col overflow-hidden text-slate-900 dark:text-slate-50'
    : 'hidden lg:block fixed top-20 right-4 bottom-36 w-[276px] z-20 pointer-events-none';

  const card = (
    <LiquidGlass
      sampleProviderRef={sampleProviderRef}
      initial={isMobileDrawer ? false : { opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={
        isMobileDrawer
          ? 'pointer-events-auto flex-1 min-h-0 rounded-[20px] p-4 flex flex-col overflow-hidden text-slate-900 dark:text-slate-50'
          : 'pointer-events-auto max-h-full rounded-[20px] p-4 flex flex-col overflow-hidden text-slate-900 dark:text-slate-50'
      }
    >
        <motion.div
          key={
            singleAnn
              ? `ann-${singleAnn.id}`
              : isMulti
                ? `multi-${selectedAnns.length}`
                : `page-${currentPageMeta?.pageNumber ?? 1}`
          }
          initial={{ opacity: 0.4, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14 }}
          className="flex flex-col min-h-0 flex-1 overflow-hidden"
        >
          {isMulti ? (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    Selezione multipla
                  </p>
                  <h2 className="text-sm font-display font-bold truncate text-slate-900 dark:text-white">
                    {selectedAnns.length} elementi selezionati
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onDeselectAll}
                  aria-label="Deseleziona tutti gli elementi"
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-3 flex-1 overflow-y-auto glass-scroll space-y-4 pr-1">
                {/* Alignments */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Allineamento
                  </span>
                  <div className="grid grid-cols-6 gap-1">
                    {(
                      [
                        { mode: 'left', icon: AlignStartVertical, label: 'Allinea a sinistra' },
                        { mode: 'centerX', icon: AlignCenterVertical, label: 'Allinea al centro orizzontale' },
                        { mode: 'right', icon: AlignEndVertical, label: 'Allinea a destra' },
                        { mode: 'top', icon: AlignStartHorizontal, label: 'Allinea in alto' },
                        { mode: 'centerY', icon: AlignCenterHorizontal, label: 'Allinea al centro verticale' },
                        { mode: 'bottom', icon: AlignEndHorizontal, label: 'Allinea in basso' },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.mode}
                          type="button"
                          onClick={() => onAlignSelected(item.mode)}
                          aria-label={item.label}
                          title={item.label}
                          className="p-2 rounded-xl bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 flex items-center justify-center transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Distribute */}
                {selectedAnns.length >= 3 && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Distribuzione
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onDistributeSelected('horizontal')}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                      >
                        <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                        Orizzontale
                      </button>
                      <button
                        type="button"
                        onClick={() => onDistributeSelected('vertical')}
                        className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                      >
                        <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
                        Verticale
                      </button>
                    </div>
                  </div>
                )}

                {/* Group / Ungroup */}
                <div>
                  <button
                    type="button"
                    onClick={onToggleGroupSelected}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-blue-600/12 text-blue-700 dark:text-blue-300 hover:bg-blue-600/20 transition-colors"
                  >
                    {allGrouped ? (
                      <>
                        <Ungroup className="w-3.5 h-3.5" />
                        Separa gruppo
                      </>
                    ) : (
                      <>
                        <Group className="w-3.5 h-3.5" />
                        Raggruppa selezione
                      </>
                    )}
                  </button>
                </div>

                {/* Quick Group Rotation */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Ruota selezione
                  </span>
                  <div className="flex items-center gap-1">
                    {[0, 45, 90, 180, 270].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => onRotateSelectedByPresets(deg)}
                        className="flex-1 py-1.5 rounded-xl text-[11px] font-mono bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>

                {/* Z-Order */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Sovrapponi elementi
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onReorderZ(selectedIds, 'front')}
                      aria-label="Porta in primo piano"
                      title="In primo piano"
                      className="py-2 rounded-xl bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 flex items-center justify-center"
                    >
                      <ChevronsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderZ(selectedIds, 'forward')}
                      aria-label="Sposta avanti"
                      title="Avanti"
                      className="py-2 rounded-xl bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 flex items-center justify-center"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderZ(selectedIds, 'backward')}
                      aria-label="Sposta indietro"
                      title="Indietro"
                      className="py-2 rounded-xl bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 flex items-center justify-center"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderZ(selectedIds, 'back')}
                      aria-label="Porta in fondo"
                      title="In fondo"
                      className="py-2 rounded-xl bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 flex items-center justify-center"
                    >
                      <ChevronsDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={onCopySelected}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-2xl text-[11px] font-semibold bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    Copia
                  </button>
                  <button
                    type="button"
                    onClick={onDuplicateSelected}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-2xl text-[11px] font-semibold bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplica
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteSelected}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-2xl text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Elimina
                  </button>
                </div>
              </div>
            </>
          ) : singleAnn ? (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    Hai selezionato
                  </p>
                  <h2 className="text-sm font-display font-bold truncate text-slate-900 dark:text-white">
                    {singleAnn.name || getAnnotationSummary(singleAnn)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onDeselectAll}
                  aria-label="Chiudi selezione"
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-xs font-semibold bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Fine</span>
                </button>
              </div>

              <div className="mt-3 flex-1 overflow-y-auto glass-scroll space-y-4 pr-1">
                {/* Friendly Big Size Controls (works for ALL element types) */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Dimensione
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="inspector-scale-down"
                      disabled={singleAnn.locked}
                      onClick={() => onScaleSelected(0.84)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/12 transition-colors disabled:opacity-40"
                    >
                      <Minus className="w-4 h-4 text-blue-600 dark:text-blue-300" />
                      Più piccolo
                    </button>
                    <button
                      type="button"
                      data-testid="inspector-scale-up"
                      disabled={singleAnn.locked}
                      onClick={() => onScaleSelected(1.18)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/12 transition-colors disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4 text-blue-600 dark:text-blue-300" />
                      Più grande
                    </button>
                  </div>
                </div>

                {/* Friendly Big Rotation Controls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Ruota
                    </span>
                    <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-white/60 dark:bg-slate-950/45 border border-slate-900/10 dark:border-white/15 w-[68px]">
                      <input
                        type="number"
                        step={5}
                        disabled={singleAnn.locked}
                        aria-label="Angolo di rotazione"
                        value={Math.round(singleAnn.rotation ?? 0)}
                        onChange={(e) =>
                          onUpdateAnnotation(
                            {
                              ...singleAnn,
                              rotation: normalizeAngleDeg(Number(e.target.value) || 0),
                            },
                            true
                          )
                        }
                        className="w-full text-right text-xs font-mono bg-transparent focus:outline-none disabled:opacity-50"
                      />
                      <span className="text-[11px] text-slate-500">°</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="inspector-rotate-ccw"
                      disabled={singleAnn.locked}
                      onClick={() =>
                        onUpdateAnnotation(
                          {
                            ...singleAnn,
                            rotation: normalizeAngleDeg((singleAnn.rotation ?? 0) - 15),
                          },
                          true
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/12 transition-colors disabled:opacity-40"
                    >
                      <RotateCcw className="w-4 h-4 text-blue-600 dark:text-blue-300" />
                      -15°
                    </button>
                    <button
                      type="button"
                      data-testid="inspector-rotate-cw"
                      disabled={singleAnn.locked}
                      onClick={() =>
                        onUpdateAnnotation(
                          {
                            ...singleAnn,
                            rotation: normalizeAngleDeg((singleAnn.rotation ?? 0) + 15),
                          },
                          true
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/12 transition-colors disabled:opacity-40"
                    >
                      <RotateCw className="w-4 h-4 text-blue-600 dark:text-blue-300" />
                      +15°
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {ROTATE_PRESETS.map((deg) => {
                      const active = Math.round(singleAnn.rotation ?? 0) === deg;
                      return (
                        <button
                          key={deg}
                          type="button"
                          disabled={singleAnn.locked}
                          onClick={() =>
                            onUpdateAnnotation({ ...singleAnn, rotation: deg }, true)
                          }
                          className={`flex-1 py-1.5 rounded-xl text-[11px] font-mono transition-colors disabled:opacity-40 ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20'
                          }`}
                        >
                          {deg}°
                        </button>
                      );
                    })}
                  </div>
                </div>

                {singleAnn.kind === 'text' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        Contenuto testo
                      </label>
                      <textarea
                        rows={3}
                        value={singleAnn.text}
                        onFocus={() => onBeginEditSession?.()}
                        onChange={(e) =>
                          onUpdateAnnotation(
                            { ...singleAnn, text: e.target.value },
                            false
                          )
                        }
                        className="w-full rounded-2xl px-3 py-2 text-sm bg-white/65 dark:bg-slate-950/55 border border-slate-900/10 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Carattere
                        </label>
                        <select
                          aria-label="Carattere testo"
                          value={singleAnn.fontFamily}
                          onChange={(e) =>
                            onUpdateAnnotation(
                              {
                                ...singleAnn,
                                fontFamily: e.target.value as PdfFontFamily,
                              },
                              true
                            )
                          }
                          className="w-full rounded-xl px-2.5 py-2 text-xs font-medium bg-white/70 dark:bg-slate-950/55 border border-slate-900/10 dark:border-white/15"
                        >
                          <option value="Helvetica">Lineare</option>
                          <option value="TimesRoman">Classico</option>
                          <option value="Courier">Macchina da scrivere</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Stile
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAnnotation(
                                { ...singleAnn, bold: !singleAnn.bold },
                                true
                              )
                            }
                            aria-pressed={singleAnn.bold}
                            className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                              singleAnn.bold
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white/60 dark:bg-white/10 border-slate-900/10 dark:border-white/15'
                            }`}
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAnnotation(
                                { ...singleAnn, italic: !singleAnn.italic },
                                true
                              )
                            }
                            aria-pressed={singleAnn.italic}
                            className={`flex-1 py-1.5 rounded-xl text-xs italic font-serif border transition-colors ${
                              singleAnn.italic
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white/60 dark:bg-white/10 border-slate-900/10 dark:border-white/15'
                            }`}
                          >
                            I
                          </button>
                        </div>
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        Adatta grandezza al riquadro
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(singleAnn.fitToBox)}
                        onChange={(e) =>
                          onUpdateAnnotation(
                            { ...singleAnn, fitToBox: e.target.checked },
                            true
                          )
                        }
                        className="w-4 h-4 rounded accent-[#0066e0]"
                      />
                    </label>

                    {!singleAnn.fitToBox && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Grandezza testo
                          </span>
                          <span className="font-mono text-slate-600 dark:text-slate-300">
                            {singleAnn.fontSize}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={9}
                          max={48}
                          value={singleAnn.fontSize}
                          aria-label="Grandezza del testo"
                          onPointerDown={() => onBeginEditSession?.()}
                          onChange={(e) =>
                            onUpdateAnnotation(
                              { ...singleAnn, fontSize: Number(e.target.value) },
                              false
                            )
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </>
                )}

                {showColorSwatches && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      Colore
                    </span>
                    <div className="flex items-center gap-2 flex-wrap p-1 -m-1">
                      {swatches.map((hex) => {
                        const active = activeColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Colore ${hex}`}
                            onClick={() =>
                              onUpdateAnnotation(
                                { ...singleAnn, color: hex } as PdfAnnotation,
                                true
                              )
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-[26px] h-[26px] rounded-full transition-transform ${
                              active
                                ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-[#161b22] scale-105'
                                : 'ring-1 ring-black/15 dark:ring-white/20 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label
                        title="Scegli un altro colore"
                        className="relative w-[26px] h-[26px] rounded-full border border-slate-900/20 dark:border-white/25 overflow-hidden cursor-pointer hover:scale-105 transition-transform flex items-center justify-center bg-white dark:bg-slate-800"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full opacity-90"
                          style={{
                            background:
                              'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #3b82f6, #a855f7, #ef4444)',
                          }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-[4px] rounded-full bg-white dark:bg-slate-900"
                        />
                        <input
                          type="color"
                          value={activeColor}
                          aria-label="Scegli un altro colore"
                          onFocus={() => onBeginEditSession?.()}
                          onChange={(e) =>
                            onUpdateAnnotation(
                              { ...singleAnn, color: e.target.value.toUpperCase() } as PdfAnnotation,
                              false
                            )
                          }
                          className="opacity-0 w-full h-full cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {(singleAnn.kind === 'draw' ||
                  singleAnn.kind === 'line' ||
                  singleAnn.kind === 'arrow' ||
                  singleAnn.kind === 'rect' ||
                  singleAnn.kind === 'circle' ||
                  singleAnn.kind === 'highlight_stroke') && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Spessore
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {singleAnn.strokeWidth}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={singleAnn.kind === 'highlight_stroke' ? 42 : 12}
                      step={singleAnn.kind === 'highlight_stroke' ? 1 : 0.5}
                      value={singleAnn.strokeWidth}
                      aria-label="Spessore"
                      onPointerDown={() => onBeginEditSession?.()}
                      onChange={(e) =>
                        onUpdateAnnotation(
                          {
                            ...singleAnn,
                            strokeWidth: Number(e.target.value),
                          } as PdfAnnotation,
                          false
                        )
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}

                {(singleAnn.kind === 'rect' || singleAnn.kind === 'circle') && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Riempimento
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {Math.round(singleAnn.fillOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.9}
                      step={0.05}
                      value={singleAnn.fillOpacity}
                      aria-label="Riempimento forma"
                      onPointerDown={() => onBeginEditSession?.()}
                      onChange={(e) =>
                        onUpdateAnnotation(
                          {
                            ...singleAnn,
                            fillOpacity: Number(e.target.value),
                          },
                          false
                        )
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}

                {singleAnn.kind === 'highlight_dot' && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Grandezza punto
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {Math.round((singleAnn.radius / 0.2) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.008}
                      max={0.2}
                      step={0.002}
                      value={singleAnn.radius}
                      aria-label="Dimensione punto evidenziatore"
                      onPointerDown={() => onBeginEditSession?.()}
                      onChange={(e) =>
                        onUpdateAnnotation(
                          {
                            ...singleAnn,
                            radius: Number(e.target.value),
                          },
                          false
                        )
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}

                {(singleAnn.kind === 'highlight' ||
                  singleAnn.kind === 'highlight_dot' ||
                  singleAnn.kind === 'highlight_stroke' ||
                  singleAnn.kind === 'image') && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {singleAnn.kind === 'image' ? 'Trasparenza immagine' : 'Intensità colore'}
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-300">
                        {Math.round(singleAnn.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={singleAnn.kind === 'image' ? 0.1 : 0.15}
                      max={singleAnn.kind === 'image' ? 1 : 0.75}
                      step={0.05}
                      value={singleAnn.opacity}
                      aria-label="Opacità"
                      onPointerDown={() => onBeginEditSession?.()}
                      onChange={(e) =>
                        onUpdateAnnotation(
                          singleAnn.kind === 'highlight'
                            ? {
                                ...singleAnn,
                                opacity: Number(e.target.value),
                                fillOpacity: Number(e.target.value),
                              }
                            : {
                                ...singleAnn,
                                opacity: Number(e.target.value),
                              },
                          false
                        )
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}

                {/* Simple Layer Order */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Sovrapponi
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onReorderZ([singleAnn.id], 'front')}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10 transition-colors"
                    >
                      <ChevronsUp className="w-3.5 h-3.5" />
                      Primo piano
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderZ([singleAnn.id], 'back')}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10 transition-colors"
                    >
                      <ChevronsDown className="w-3.5 h-3.5" />
                      Sfondo
                    </button>
                  </div>
                </div>

                {/* Big Primary Actions */}
                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onDuplicateSelected}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                  >
                    <Copy className="w-4 h-4" />
                    Duplica
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteSelected}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/12 hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Elimina
                  </button>
                </div>

                {/* Progressive Disclosure: Advanced Options */}
                <details className="group pt-2 border-t border-slate-900/10 dark:border-white/10">
                  <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white select-none">
                    <span>Altre impostazioni</span>
                    <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-3 space-y-3">
                    <label className="block">
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Etichetta elemento
                      </span>
                      <input
                        type="text"
                        value={singleAnn.name ?? ''}
                        placeholder={getAnnotationSummary(singleAnn)}
                        aria-label="Etichetta elemento"
                        onFocus={() => onBeginEditSession?.()}
                        onChange={(e) =>
                          onUpdateAnnotation(
                            { ...singleAnn, name: e.target.value || undefined },
                            false
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white/70 dark:bg-slate-950/45 border border-slate-900/10 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[#0066e0]/50"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAnnotation({ ...singleAnn, locked: !singleAnn.locked }, true)
                        }
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                          singleAnn.locked
                            ? 'bg-amber-600 text-white'
                            : 'bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10'
                        }`}
                      >
                        {singleAnn.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {singleAnn.locked ? 'Bloccato' : 'Blocca'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAnnotation({ ...singleAnn, hidden: !singleAnn.hidden }, true)
                        }
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10 transition-colors"
                      >
                        {singleAnn.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {singleAnn.hidden ? 'Mostra' : 'Nascondi'}
                      </button>
                      <button
                        type="button"
                        onClick={onCopySelected}
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10 transition-colors"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        Copia
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onReorderZ([singleAnn.id], 'forward')}
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10"
                      >
                        <ArrowUp className="w-3 h-3" />
                        Un livello su
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderZ([singleAnn.id], 'backward')}
                        className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-900/8 dark:border-white/10"
                      >
                        <ArrowDown className="w-3 h-3" />
                        Un livello giù
                      </button>
                    </div>

                    {singleBounds && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { key: 'x', label: 'Sinistra', val: singleBounds.x },
                            { key: 'y', label: 'Alto', val: singleBounds.y },
                            { key: 'width', label: 'Largh.', val: singleBounds.width },
                            { key: 'height', label: 'Altezza', val: singleBounds.height },
                          ] as const
                        ).map((f) => (
                          <label
                            key={f.key}
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/70 dark:bg-slate-950/45 border border-slate-900/10 dark:border-white/15"
                          >
                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                              {f.label}
                            </span>
                            <input
                              type="number"
                              step={0.5}
                              disabled={singleAnn.locked}
                              aria-label={f.label}
                              value={Number((f.val * 100).toFixed(1))}
                              onChange={(e) =>
                                updateSingleBoundField(f.key, Number(e.target.value))
                              }
                              className="w-full text-right text-xs font-mono bg-transparent focus:outline-none disabled:opacity-50"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              </div>
            </>
          ) : (
            <>
              <div className="pb-3 border-b border-slate-900/10 dark:border-white/10">
                <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  Documento
                </p>
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {currentPageMeta
                    ? `Pagina ${currentPageMeta.pageNumber} di ${totalPages}`
                    : 'Pagina attiva'}
                </h2>
              </div>

              <div className="mt-3 flex-1 overflow-y-auto glass-scroll space-y-4 pr-1">
                {activeTool !== 'select' && (
                  <div className="space-y-3 pb-3 border-b border-slate-900/10 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Stile
                      </span>
                      {activeTool === 'signature' && (
                        <button
                          type="button"
                          onClick={onOpenSignatureModal}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <PenTool className="w-3 h-3" />
                          Cambia firma
                        </button>
                      )}
                    </div>

                    {showColorSwatches && (
                      <div className="flex items-center gap-2 flex-wrap p-1 -m-1">
                        {swatches.map((hex) => {
                          const active = activeColor.toLowerCase() === hex.toLowerCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Imposta colore ${hex}`}
                              onClick={() =>
                                onChangeToolSettings(
                                  isHighlightMode
                                    ? { highlightColor: hex }
                                    : { color: hex }
                                )
                              }
                              style={{ backgroundColor: hex }}
                              className={`w-6 h-6 rounded-full transition-transform ${
                                active
                                  ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-[#161b22] scale-105'
                                  : 'ring-1 ring-black/15 dark:ring-white/20 hover:scale-105'
                              }`}
                            />
                          );
                        })}
                        <label
                          title="Scegli un altro colore"
                          className="relative w-6 h-6 rounded-full border border-slate-900/20 dark:border-white/25 overflow-hidden cursor-pointer hover:scale-105 transition-transform flex items-center justify-center bg-white dark:bg-slate-800"
                        >
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full opacity-90"
                            style={{
                              background:
                                'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #3b82f6, #a855f7, #ef4444)',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-[4px] rounded-full bg-white dark:bg-slate-900"
                          />
                          <input
                            type="color"
                            value={activeColor}
                            aria-label="Scegli un altro colore"
                            onChange={(e) => {
                              const hex = e.target.value.toUpperCase();
                              onChangeToolSettings(
                                isHighlightMode
                                  ? { highlightColor: hex }
                                  : { color: hex }
                              );
                            }}
                            className="opacity-0 w-full h-full cursor-pointer"
                          />
                        </label>
                      </div>
                    )}

                    {activeTool === 'text' && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <Type className="w-3.5 h-3.5" />
                            Dimensione testo
                          </span>
                          <span className="font-mono">{toolSettings.fontSize}</span>
                        </div>
                        <input
                          type="range"
                          min={9}
                          max={36}
                          value={toolSettings.fontSize}
                          aria-label="Dimensione testo predefinita"
                          onChange={(e) =>
                            onChangeToolSettings({ fontSize: Number(e.target.value) })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}

                    {(activeTool === 'draw' ||
                      activeTool === 'rect' ||
                      activeTool === 'circle' ||
                      activeTool === 'line' ||
                      activeTool === 'arrow') && (
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-600 dark:text-slate-300">
                            Spessore
                          </span>
                          <span className="font-mono">{toolSettings.strokeWidth}</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={12}
                          step={0.5}
                          value={toolSettings.strokeWidth}
                          aria-label="Spessore predefinito"
                          onChange={(e) =>
                            onChangeToolSettings({
                              strokeWidth: Number(e.target.value),
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Gestisci pagina
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onRotatePage(-90)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ruota -90°
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotatePage(90)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Ruota +90°
                    </button>
                    <button
                      type="button"
                      onClick={onDuplicatePage}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplica
                    </button>
                    <button
                      type="button"
                      onClick={onInsertBlankPage}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      Nuova pagina
                    </button>
                  </div>

                  {totalPages > 1 && (
                    <button
                      type="button"
                      onClick={onDeletePage}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Elimina pagina corrente
                    </button>
                  )}
                </div>

                {/* Page Numbers & Collapsed Advanced Options */}
                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Aggiungi numeri di pagina
                    </span>
                    <input
                      type="checkbox"
                      checked={addPageNumbers}
                      onChange={(e) => onTogglePageNumbers(e.target.checked)}
                      className="w-4 h-4 rounded accent-blue-600"
                    />
                  </label>

                  <details className="group pt-2 border-t border-slate-900/10 dark:border-white/10">
                    <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white select-none">
                      <span>Altre impostazioni</span>
                      <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-2.5 space-y-2.5">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          Linee di guida automatiche
                        </span>
                        <input
                          type="checkbox"
                          checked={snapEnabled}
                          onChange={(e) => onToggleSnapEnabled(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#0066e0]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          Mantieni dentro il foglio
                        </span>
                        <input
                          type="checkbox"
                          checked={constrainToPage}
                          onChange={(e) => onToggleConstrainToPage(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#0066e0]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          Aiuta a ruotare dritto
                        </span>
                        <input
                          type="checkbox"
                          checked={snapRotation}
                          onChange={(e) => onToggleSnapRotation(e.target.checked)}
                          className="w-4 h-4 rounded accent-[#0066e0]"
                        />
                      </label>
                    </div>
                  </details>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </LiquidGlass>
  );

  if (isMobileDrawer) {
    return <div className={wrapperClass}>{card}</div>;
  }

  return (
    <aside aria-label="Opzioni documento e pagina" className={wrapperClass}>
      {card}
    </aside>
  );
};
