import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileDiff,
  FileText,
  GitCompare,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { downloadTextFile } from '../utils/brightPdfBrowser';
import { stripFileExtension } from '../utils/brightPdfHelpers';
import {
  generateFullCompareReport,
  getPdfPageCountQuick,
  renderComparePagePair,
  type CompareViewMode,
  type RenderedComparePagePair,
} from '../utils/pdfCompare';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface ComparePdfModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  pageCount: number;
  onClose: () => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const ComparePdfModal: React.FC<ComparePdfModalProps> = ({
  open,
  pdfBytes,
  docName,
  pageCount,
  onClose,
  onNotify,
  sampleProviderRef,
}) => {
  const inputARef = useRef<HTMLInputElement | null>(null);
  const inputBRef = useRef<HTMLInputElement | null>(null);

  const [localBytesA, setLocalBytesA] = useState<Uint8Array | null>(null);
  const [localNameA, setLocalNameA] = useState('');
  const [localPagesA, setLocalPagesA] = useState(0);

  const [bytesB, setBytesB] = useState<Uint8Array | null>(null);
  const [nameB, setNameB] = useState('');
  const [pagesB, setPagesB] = useState(0);

  const [viewMode, setViewMode] = useState<CompareViewMode>('side_by_side');
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const [loadingPair, setLoadingPair] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [pair, setPair] = useState<RenderedComparePagePair | null>(null);

  const activeBytesA = localBytesA ?? pdfBytes;
  const activeNameA = localBytesA ? localNameA : docName || 'Documento A.pdf';
  const activePagesA = localBytesA ? localPagesA : pageCount;
  const maxPages = Math.max(activePagesA, pagesB, 1);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setLocalBytesA(null);
      setLocalNameA('');
      setLocalPagesA(0);
      setBytesB(null);
      setNameB('');
      setPagesB(0);
      setPair(null);
      setCurrentPageIdx(0);
      setZoomed(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !activeBytesA || !bytesB) {
      setPair(null);
      return;
    }
    let active = true;
    setLoadingPair(true);
    renderComparePagePair({
      bytesA: activeBytesA,
      bytesB,
      pageIndex: currentPageIdx,
      scale: zoomed ? 1.65 : 1.05,
    })
      .then((res) => {
        if (active) setPair(res);
      })
      .catch(() => {
        if (active) {
          onNotify('Errore confronto', 'Impossibile renderizzare questa pagina.', 'warning');
        }
      })
      .finally(() => {
        if (active) setLoadingPair(false);
      });
    return () => {
      active = false;
    };
  }, [open, activeBytesA, bytesB, currentPageIdx, zoomed, onNotify]);

  const handleLoadDoc = async (slot: 'A' | 'B', file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const count = await getPdfPageCountQuick(bytes);
      if (slot === 'A') {
        setLocalBytesA(bytes);
        setLocalNameA(file.name);
        setLocalPagesA(count);
      } else {
        setBytesB(bytes);
        setNameB(file.name);
        setPagesB(count);
      }
      setCurrentPageIdx(0);
    } catch {
      onNotify('PDF non leggibile', 'Impossibile aprire il file selezionato.', 'warning');
    }
  };

  const handleExportReport = async () => {
    if (!activeBytesA || !bytesB) return;
    setExportingReport(true);
    try {
      const report = await generateFullCompareReport({
        bytesA: activeBytesA,
        bytesB,
        nameA: activeNameA,
        nameB,
      });
      const outName = `confronto_${stripFileExtension(activeNameA)}_vs_${stripFileExtension(nameB)}.txt`;
      downloadTextFile(report, outName);
      onNotify('Report esportato', `Salvato come ${outName}.`, 'success');
    } catch {
      onNotify('Errore report', 'Non riesco a generare il report completo.', 'warning');
    } finally {
      setExportingReport(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/35 backdrop-blur-sm"
        >
          <LiquidGlass
            variant="popup"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.12 } }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Confronto tra due PDF"
            data-testid="compare-pdf-modal"
            className="w-full max-w-3xl max-h-[90svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            <input
              ref={inputARef}
              type="file"
              accept="application/pdf,.pdf"
              data-testid="compare-input-a"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleLoadDoc('A', f);
                e.target.value = '';
              }}
            />
            <input
              ref={inputBRef}
              type="file"
              accept="application/pdf,.pdf"
              data-testid="compare-input-b"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleLoadDoc('B', f);
                e.target.value = '';
              }}
            />
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-600/12 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <GitCompare className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Confronto tra due PDF
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Analisi visiva pixel-diff, affiancamento e differenze testuali
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi confronto PDF"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Document A & B selector strip */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-white/[0.04]">
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Documento A (Originale)
                  </span>
                  <span className="block text-xs font-semibold truncate">
                    {activeBytesA ? activeNameA : 'Nessun PDF selezionato'}
                  </span>
                  {activeBytesA && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {activePagesA} {activePagesA === 1 ? 'pagina' : 'pagine'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => inputARef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.12] whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {activeBytesA ? 'Cambia' : 'Carica A'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-white/[0.04]">
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Documento B (Confronto)
                  </span>
                  <span className="block text-xs font-semibold truncate">
                    {bytesB ? nameB : 'Carica il secondo PDF'}
                  </span>
                  {bytesB && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {pagesB} {pagesB === 1 ? 'pagina' : 'pagine'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="compare-load-b-btn"
                  onClick={() => inputBRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-blue)] text-white hover:bg-[var(--accent-blue-hover)] whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {bytesB ? 'Cambia B' : 'Carica B'}
                </button>
              </div>
            </div>

            {activeBytesA && bytesB ? (
              <>
                {/* Structural summary + mode switcher */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Pagine: {activePagesA} vs {pagesB}
                    </span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>
                      {activePagesA === pagesB
                        ? 'Struttura uniforme'
                        : `${Math.abs(activePagesA - pagesB)} pag. di differenza`}
                    </span>
                    {pair && pair.hasPageA && pair.hasPageB && (
                      <>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {pair.diffPercent.toFixed(1).replace('.', ',')}% area modificata
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      aria-label={zoomed ? 'Riduci zoom confronto' : 'Aumenta zoom confronto'}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11]"
                    >
                      {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                      {zoomed ? '100%' : 'Zoom'}
                    </button>
                  </div>
                </div>

                {/* 3 Inspection modes */}
                <div className="mt-3 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'side_by_side', label: 'Affiancato', icon: Columns2 },
                      { id: 'pixel_diff', label: 'Diff. visive', icon: FileDiff },
                      { id: 'text_diff', label: 'Diff. testo', icon: FileText },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`compare-mode-${tab.id}`}
                        onClick={() => setViewMode(tab.id)}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                          viewMode === tab.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Viewport */}
                <div className="mt-3 min-h-[260px] max-h-[44svh] overflow-auto glass-scroll rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-slate-950/50 p-3">
                  {loadingPair ? (
                    <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                      Calcolo differenze della pagina {currentPageIdx + 1}...
                    </div>
                  ) : !pair ? null : viewMode === 'side_by_side' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          A · {activeNameA}
                        </span>
                        {pair.dataUrlA ? (
                          <img
                            src={pair.dataUrlA}
                            alt={`Pagina ${pair.pageNumber} Documento A`}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                          />
                        ) : (
                          <div className="h-44 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-500">
                            Pagina assente nel Documento A
                          </div>
                        )}
                      </div>
                      <div className="space-y-1">
                        <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          B · {nameB}
                        </span>
                        {pair.dataUrlB ? (
                          <img
                            src={pair.dataUrlB}
                            alt={`Pagina ${pair.pageNumber} Documento B`}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                          />
                        ) : (
                          <div className="h-44 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-500">
                            Pagina assente nel Documento B
                          </div>
                        )}
                      </div>
                    </div>
                  ) : viewMode === 'pixel_diff' ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600 dark:text-slate-300">
                          Le aree modificate sono evidenziate in rosso magenta.
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                          {pair.diffPercent.toFixed(1).replace('.', ',')}% differenza visiva
                        </span>
                      </div>
                      {pair.diffDataUrl ? (
                        <img
                          src={pair.diffDataUrl}
                          alt={`Differenze visive pagina ${pair.pageNumber}`}
                          className="mx-auto max-w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white"
                        />
                      ) : (
                        <div className="h-44 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-500">
                          Una delle due versioni non contiene questa pagina.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-3 text-xs font-medium tabular-nums">
                        <span className="text-emerald-700 dark:text-emerald-300">
                          +{pair.textDiff.addedCount} aggiunte
                        </span>
                        <span className="text-rose-700 dark:text-rose-300">
                          −{pair.textDiff.removedCount} rimosse
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {pair.textDiff.sameCount} invariate
                        </span>
                      </div>
                      {pair.textDiff.entries.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">
                          Nessun testo selezionabile presente su questa pagina.
                        </p>
                      ) : (
                        <div className="space-y-1 font-mono text-xs">
                          {pair.textDiff.entries.map((entry, idx) => (
                            <div
                              key={idx}
                              className={`px-2.5 py-1 rounded-md whitespace-pre-wrap break-words ${
                                entry.type === 'added'
                                  ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                                  : entry.type === 'removed'
                                    ? 'bg-rose-500/15 text-rose-900 dark:text-rose-200'
                                    : 'text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="inline-block w-4 font-bold select-none">
                                {entry.type === 'added' ? '+' : entry.type === 'removed' ? '−' : ' '}
                              </span>
                              {entry.text || ' '}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Page pager + Export report */}
                <div className="mt-4 pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPageIdx === 0 || loadingPair}
                      onClick={() => setCurrentPageIdx((p) => Math.max(0, p - 1))}
                      aria-label="Pagina precedente"
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/[0.06] dark:bg-white/[0.09] disabled:opacity-35"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2 text-xs font-semibold tabular-nums">
                      Pagina {currentPageIdx + 1} di {maxPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPageIdx >= maxPages - 1 || loadingPair}
                      onClick={() => setCurrentPageIdx((p) => Math.min(maxPages - 1, p + 1))}
                      aria-label="Pagina successiva"
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-900/[0.06] dark:bg-white/[0.09] disabled:opacity-35"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="compare-export-report-btn"
                    disabled={exportingReport}
                    onClick={() => void handleExportReport()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exportingReport ? 'Generazione report...' : 'Esporta report differenze (.txt)'}
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-5 py-10 px-4 text-center rounded-xl border border-dashed border-slate-900/15 dark:border-white/15">
                <GitCompare className="w-7 h-7 mx-auto text-violet-600 dark:text-violet-300 mb-2" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Seleziona due documenti PDF da confrontare
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Carica il Documento B (e opzionalmente sostituisci A) per visualizzare le differenze affiancate, pixel per pixel o sul testo.
                </p>
              </div>
            )}
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
