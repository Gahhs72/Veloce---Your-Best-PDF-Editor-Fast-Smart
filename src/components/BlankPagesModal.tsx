import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Eraser,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BLANK_SENSITIVITY_OPTIONS,
  analyzePdfBlankPages,
  removeBlankPagesFromPdf,
  type AnalyzedPageInfo,
  type BlankSensitivity,
} from '../utils/blankPageDetector';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface BlankPagesModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const BlankPagesModal: React.FC<BlankPagesModalProps> = ({
  open,
  pdfBytes,
  docName,
  onClose,
  onApplyToDocument,
  onNotify,
  sampleProviderRef,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localBytes, setLocalBytes] = useState<Uint8Array | null>(null);
  const [localName, setLocalName] = useState('');

  const [sensitivity, setSensitivity] = useState<BlankSensitivity>('balanced');
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [analyzedPages, setAnalyzedPages] = useState<AnalyzedPageInfo[]>([]);
  const [selectedToRemove, setSelectedToRemove] = useState<Set<number>>(new Set());
  const [removing, setRemoving] = useState(false);

  const activeBytes = localBytes ?? pdfBytes;
  const activeName = localBytes ? localName : docName || 'documento.pdf';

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
      setLocalBytes(null);
      setLocalName('');
      setAnalyzedPages([]);
      setSelectedToRemove(new Set());
      setScanProgress('');
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !activeBytes) {
      setAnalyzedPages([]);
      setSelectedToRemove(new Set());
      return;
    }
    let active = true;
    setScanning(true);
    setScanProgress('Analisi pagine in corso...');

    analyzePdfBlankPages(activeBytes, sensitivity, (cur, total) => {
      if (active) {
        setScanProgress(`Analisi pagina ${cur} di ${total}...`);
      }
    })
      .then((pages) => {
        if (!active) return;
        setAnalyzedPages(pages);
        const blanks = pages.filter((p) => p.isBlank).map((p) => p.pageIndex);
        // Safety guard: never auto-select every single page
        const initialSet = new Set(
          blanks.length >= pages.length ? blanks.slice(0, Math.max(0, pages.length - 1)) : blanks
        );
        setSelectedToRemove(initialSet);
      })
      .catch(() => {
        if (active) {
          onNotify(
            'Analisi non riuscita',
            'Impossibile analizzare le pagine di questo PDF.',
            'warning'
          );
        }
      })
      .finally(() => {
        if (active) {
          setScanning(false);
          setScanProgress('');
        }
      });

    return () => {
      active = false;
    };
  }, [open, activeBytes, sensitivity, onNotify]);

  const detectedBlankPages = useMemo(
    () => analyzedPages.filter((p) => p.isBlank),
    [analyzedPages]
  );

  const wouldDeleteAll =
    analyzedPages.length > 0 && selectedToRemove.size >= analyzedPages.length;

  const togglePage = (pageIdx: number) => {
    setSelectedToRemove((prev) => {
      const next = new Set(prev);
      if (next.has(pageIdx)) next.delete(pageIdx);
      else next.add(pageIdx);
      return next;
    });
  };

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalBytes(new Uint8Array(buf));
    setLocalName(file.name);
  };

  const handleRemoveSelected = async () => {
    if (!activeBytes || selectedToRemove.size === 0 || wouldDeleteAll) return;
    setRemoving(true);
    try {
      const res = await removeBlankPagesFromPdf(
        activeBytes,
        Array.from(selectedToRemove)
      );
      onApplyToDocument(res.outputBytes, localBytes ? localName : undefined);
      onNotify(
        'Pagine vuote rimosse',
        `Eliminate ${res.removedCount} ${res.removedCount === 1 ? 'pagina' : 'pagine'} · restano ${res.keptCount} pagine (puoi annullare con Annulla).`,
        'success'
      );
      onClose();
    } catch (err) {
      onNotify(
        'Rimozione non completata',
        err instanceof Error ? err.message : 'Errore durante la rimozione.',
        'warning'
      );
    } finally {
      setRemoving(false);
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
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleSelectPdf(f);
              e.target.value = '';
            }}
          />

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
            aria-label="Rileva e rimuovi pagine vuote"
            data-testid="blank-pages-modal"
            className="w-full max-w-2xl max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-600/12 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Eraser className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Rileva e rimuovi pagine vuote
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeBytes
                      ? `${activeName} · ${analyzedPages.length || '...'} pagine`
                      : 'Apri un PDF nell’editor o caricane uno'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi rilevamento pagine vuote"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {scanning
                  ? scanProgress
                  : activeBytes
                    ? `Rilevate ${detectedBlankPages.length} pagine vuote su ${analyzedPages.length}`
                    : 'Nessun documento selezionato.'}
              </span>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeBytes ? 'Cambia PDF' : 'Scegli PDF'}
              </button>
            </div>

            {/* 3 Sensitivity Levels */}
            <div className="mt-4">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Sensibilità rilevamento
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {BLANK_SENSITIVITY_OPTIONS.map((opt) => {
                  const active = sensitivity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`blank-sensitivity-${opt.id}`}
                      onClick={() => setSensitivity(opt.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/[0.08]'
                          : 'border-slate-900/10 dark:border-white/10 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                        {opt.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results grid */}
            <div className="mt-4">
              {!activeBytes ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                  Seleziona un documento PDF per avviare la scansione delle pagine vuote.
                </p>
              ) : scanning ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {scanProgress || 'Analisi in corso...'}
                </div>
              ) : detectedBlankPages.length === 0 ? (
                <div className="py-8 px-4 rounded-xl border border-slate-900/10 dark:border-white/10 text-center">
                  <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-600 dark:text-emerald-400 mb-1.5" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Nessuna pagina vuota rilevata con sensibilità {BLANK_SENSITIVITY_OPTIONS.find((o) => o.id === sensitivity)?.label}.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Se il file contiene scansioni con ombre o aloni marcati, prova la modalità Aggressiva.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      Pagine vuote trovate ({detectedBlankPages.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedToRemove.size > 0) {
                          setSelectedToRemove(new Set());
                        } else {
                          const all = detectedBlankPages.map((p) => p.pageIndex);
                          setSelectedToRemove(
                            new Set(
                              all.length >= analyzedPages.length
                                ? all.slice(0, Math.max(0, analyzedPages.length - 1))
                                : all
                            )
                          );
                        }
                      }}
                      className="text-xs font-semibold text-[var(--accent-blue)] hover:underline"
                    >
                      {selectedToRemove.size > 0 ? 'Deseleziona tutte' : 'Seleziona tutte'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto glass-scroll p-0.5">
                    {detectedBlankPages.map((page) => {
                      const checked = selectedToRemove.has(page.pageIndex);
                      return (
                        <label
                          key={page.pageIndex}
                          className={`flex flex-col rounded-xl border p-2 cursor-pointer transition-colors ${
                            checked
                              ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/[0.06]'
                              : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 mb-1.5">
                            <span className="text-xs font-semibold tabular-nums">
                              Pagina {page.pageNumber}
                            </span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePage(page.pageIndex)}
                              aria-label={`Seleziona pagina ${page.pageNumber} per rimozione`}
                              className="w-4 h-4 accent-[var(--accent-blue)]"
                            />
                          </div>
                          {page.thumbnailUrl && (
                            <img
                              src={page.thumbnailUrl}
                              alt={`Anteprima pagina ${page.pageNumber}`}
                              className="w-full h-24 object-contain rounded-md bg-white border border-slate-200 dark:border-slate-700"
                            />
                          )}
                          <span className="mt-1.5 text-[10.5px] text-slate-600 dark:text-slate-300 leading-tight">
                            {page.reason}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {wouldDeleteAll && (
              <div className="mt-3 flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Il documento deve conservare almeno 1 pagina valida: deseleziona almeno una pagina per procedere.
                </span>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex justify-end">
              <button
                type="button"
                data-testid="blank-remove-btn"
                disabled={
                  !activeBytes ||
                  scanning ||
                  removing ||
                  selectedToRemove.size === 0 ||
                  wouldDeleteAll
                }
                onClick={() => void handleRemoveSelected()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-45 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {removing
                  ? 'Rimozione...'
                  : `Rimuovi ${selectedToRemove.size} ${selectedToRemove.size === 1 ? 'pagina selezionata' : 'pagine selezionate'}`}
              </button>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
