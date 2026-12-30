import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileSearch,
  ScanText,
  Upload,
  X,
} from 'lucide-react';
import { downloadBytes, downloadTextFile } from '../utils/brightPdfBrowser';
import { stripFileExtension } from '../utils/brightPdfHelpers';
import {
  OCR_LANGUAGES,
  embedSearchableOcrTextLayer,
  formatOcrPlainText,
  resolveOcrPageIndices,
  runPdfOcr,
  type OcrLanguageCode,
  type OcrPageRangeMode,
  type OcrPageResult,
} from '../utils/ocrEngine';
import { getPdfPageCountQuick } from '../utils/pdfCompare';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface OcrPdfModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  pageCount: number;
  currentPageIndex: number;
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const OcrPdfModal: React.FC<OcrPdfModalProps> = ({
  open,
  pdfBytes,
  docName,
  pageCount,
  currentPageIndex,
  onClose,
  onApplyToDocument,
  onNotify,
  sampleProviderRef,
}) => {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [localBytes, setLocalBytes] = useState<Uint8Array | null>(null);
  const [localName, setLocalName] = useState('');
  const [localPageCount, setLocalPageCount] = useState(0);

  const [lang, setLang] = useState<OcrLanguageCode>('ita');
  const [rangeMode, setRangeMode] = useState<OcrPageRangeMode>('all');
  const [customRange, setCustomRange] = useState('1');

  const [running, setRunning] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [percent, setPercent] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [results, setResults] = useState<OcrPageResult[]>([]);

  const activeBytes = localBytes ?? pdfBytes;
  const activeName = localBytes ? localName : docName || 'documento.pdf';
  const activePageCount = localBytes ? localPageCount : pageCount;

  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        abortRef.current?.abort();
        abortRef.current = null;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setLocalBytes(null);
      setLocalName('');
      setLocalPageCount(0);
      setRunning(false);
      setExportingPdf(false);
      setPercent(0);
      setStatusLabel('');
      setResults([]);
    } else if (!localBytes) {
      setCustomRange(pageCount > 1 ? `1-${Math.min(pageCount, 5)}` : '1');
    }
  }, [open, pageCount, localBytes]);

  const selection = useMemo(() => {
    if (!activeBytes || activePageCount < 1) {
      return { indices: [], exceedsLargeWarning: false };
    }
    return resolveOcrPageIndices(
      rangeMode,
      localBytes ? 0 : currentPageIndex,
      customRange,
      activePageCount
    );
  }, [activeBytes, activePageCount, rangeMode, localBytes, currentPageIndex, customRange]);

  const combinedText = useMemo(() => formatOcrPlainText(results), [results]);

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const count = await getPdfPageCountQuick(bytes);
      setLocalBytes(bytes);
      setLocalName(file.name);
      setLocalPageCount(count);
      setResults([]);
      setCustomRange(count > 1 ? `1-${Math.min(count, 5)}` : '1');
    } catch {
      onNotify('PDF non leggibile', 'Impossibile aprire questo file PDF per OCR.', 'warning');
    }
  };

  const handleStartOcr = async () => {
    if (!activeBytes) {
      onNotify('Nessun PDF selezionato', 'Apri o carica un documento PDF.', 'warning');
      return;
    }
    if (selection.error || selection.indices.length === 0) {
      onNotify(
        'Intervallo non valido',
        selection.error || 'Seleziona almeno una pagina valida.',
        'warning'
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setResults([]);
    setPercent(2);
    setStatusLabel('Caricamento motore OCR in locale...');

    try {
      const ocrPages = await runPdfOcr({
        bytes: activeBytes,
        lang,
        pageIndices: selection.indices,
        signal: controller.signal,
        onProgress: (upd) => {
          setPercent(upd.percent);
          setStatusLabel(upd.statusLabel);
        },
      });
      setResults(ocrPages);
      onNotify(
        'OCR completato',
        `Testo riconosciuto su ${ocrPages.length} ${ocrPages.length === 1 ? 'pagina' : 'pagine'}.`,
        'success'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onNotify('OCR annullato', 'Elaborazione interrotta e memoria liberata.', 'info');
      } else {
        onNotify(
          'OCR non riuscito',
          'Verifica la connessione per il primo download della lingua o riprova.',
          'warning'
        );
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  };

  const handleBuildSearchablePdf = async (mode: 'download' | 'apply') => {
    if (!activeBytes || results.length === 0) return;
    setExportingPdf(true);
    try {
      const searchableBytes = await embedSearchableOcrTextLayer(activeBytes, results);
      if (mode === 'apply') {
        onApplyToDocument(searchableBytes, localBytes ? localName : undefined);
        onNotify(
          'PDF ricercabile pronto',
          'Il livello di testo selezionabile è stato incorporato nel documento.',
          'success'
        );
        handleClose();
      } else {
        const outName = `${stripFileExtension(activeName)}_ocr.pdf`;
        downloadBytes(searchableBytes, outName, 'application/pdf');
        onNotify('Download avviato', `Salvato come ${outName}.`, 'success');
      }
    } catch {
      onNotify(
        'Errore creazione PDF ricercabile',
        'Non riesco a incorporare il testo OCR su questo file.',
        'warning'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/35 backdrop-blur-sm"
        >
          <input
            ref={pdfInputRef}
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
            aria-label="OCR avanzato (Testo ricercabile)"
            data-testid="ocr-pdf-modal"
            className="w-full max-w-2xl max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-600/12 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <ScanText className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    OCR avanzato (Testo ricercabile)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Riconoscimento ottico 100% locale nel browser · 0 € costi server
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Chiudi OCR avanzato"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Source bar */}
            <div className="mt-4 flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {activeBytes ? activeName : 'Nessun PDF selezionato'}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeBytes
                    ? `${activePageCount} ${activePageCount === 1 ? 'pagina' : 'pagine'}`
                    : 'Carica un PDF scansionato dal dispositivo'}
                </span>
              </div>
              <button
                type="button"
                disabled={running}
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0 disabled:opacity-45"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeBytes ? 'Carica altro PDF' : 'Scegli PDF'}
              </button>
            </div>

            {/* Configuration controls */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ocr-lang-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Lingua del documento
                </label>
                <select
                  id="ocr-lang-select"
                  value={lang}
                  disabled={running}
                  onChange={(e) => setLang(e.target.value as OcrLanguageCode)}
                  className="w-full h-9 px-3 rounded-xl text-xs font-medium bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                >
                  {OCR_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Pagine da riconoscere
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08]">
                  {(
                    [
                      { id: 'all', label: 'Tutte' },
                      { id: 'current', label: 'Corrente' },
                      { id: 'custom', label: 'Intervallo' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={running}
                      onClick={() => setRangeMode(opt.id)}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        rangeMode === opt.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {rangeMode === 'custom' && (
              <div className="mt-3">
                <label
                  htmlFor="ocr-custom-range"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                >
                  Intervallo pagine (es. 1-5 o 2, 4)
                </label>
                <input
                  id="ocr-custom-range"
                  type="text"
                  disabled={running}
                  value={customRange}
                  onChange={(e) => setCustomRange(e.target.value)}
                  placeholder="1-5"
                  className="w-full h-9 px-3 rounded-xl text-sm font-mono tabular-nums bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                />
                {selection.error && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    {selection.error}
                  </p>
                )}
              </div>
            )}

            {selection.exceedsLargeWarning && (
              <div className="mt-3 flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Documento oltre 25 pagine: l’OCR viene eseguito localmente sul tuo dispositivo e potrebbe richiedere qualche minuto. Usa un intervallo mirato se preferisci elaborare poche pagine alla volta.
                </span>
              </div>
            )}

            {/* Progress bar */}
            {(running || percent > 0) && (
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                    {statusLabel || 'Elaborazione OCR...'}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-300 shrink-0">
                    {percent}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-violet-600 dark:bg-violet-400 transition-all duration-200"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Recognized text preview */}
            {results.length > 0 && (
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Anteprima testo riconosciuto ({results.length}{' '}
                    {results.length === 1 ? 'pagina' : 'pagine'})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(combinedText);
                        onNotify('Copiato', 'Testo OCR copiato negli appunti.', 'info');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copia tutto
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          combinedText,
                          `${stripFileExtension(activeName)}_ocr.txt`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Scarica .txt
                    </button>
                  </div>
                </div>
                <textarea
                  readOnly
                  rows={7}
                  value={combinedText}
                  aria-label="Testo riconosciuto dall'OCR"
                  className="w-full rounded-xl p-3 text-xs font-mono leading-relaxed bg-white/85 dark:bg-slate-950/60 border border-slate-900/12 dark:border-white/12 resize-none focus:outline-none"
                />
              </div>
            )}

            {/* Footer actions */}
            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-end gap-2">
              {running ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors"
                >
                  Annulla OCR
                </button>
              ) : (
                <>
                  {results.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={() => void handleBuildSearchablePdf('download')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] disabled:opacity-45"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Scarica PDF ricercabile
                      </button>
                      <button
                        type="button"
                        disabled={exportingPdf}
                        onClick={() => void handleBuildSearchablePdf('apply')}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45"
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                        Applica al documento
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-testid="ocr-start-btn"
                    disabled={!activeBytes || Boolean(selection.error)}
                    onClick={() => void handleStartOcr()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    <ScanText className="w-3.5 h-3.5" />
                    {results.length > 0 ? 'Riesegui OCR' : 'Avvia OCR'}
                  </button>
                </>
              )}
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
