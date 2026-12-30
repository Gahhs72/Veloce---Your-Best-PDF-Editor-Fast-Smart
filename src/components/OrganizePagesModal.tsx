import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PDFDocument } from 'pdf-lib';
import { Download, Hash, Scissors, Upload, X } from 'lucide-react';
import {
  formatPageNumberTemplate,
  parsePageRange,
  stripFileExtension,
  type PageNumberHorizontal,
  type PageNumberVertical,
} from '../utils/brightPdfHelpers';
import {
  addPageNumbersToPdf,
  extractPdfPages,
  splitPdfToZip,
} from '../utils/brightPdfOps';
import { downloadBytes } from '../utils/brightPdfBrowser';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface OrganizePagesModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  pageCount: number;
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const OrganizePagesModal: React.FC<OrganizePagesModalProps> = ({
  open,
  pdfBytes,
  docName,
  pageCount,
  onClose,
  onApplyToDocument,
  onNotify,
  sampleProviderRef,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'split' | 'numbers'>('split');
  const [localBytes, setLocalBytes] = useState<Uint8Array | null>(null);
  const [localName, setLocalName] = useState('');
  const [localPageCount, setLocalPageCount] = useState(0);

  // Split / extract
  const [rangeInput, setRangeInput] = useState('1');

  // Page numbers
  const [template, setTemplate] = useState('Pagina {n} di {total}');
  const [vertical, setVertical] = useState<PageNumberVertical>('bottom');
  const [horizontal, setHorizontal] = useState<PageNumberHorizontal>('center');
  const [fontSize, setFontSize] = useState(10);
  const [color, setColor] = useState('#334155');

  const [processing, setProcessing] = useState(false);

  const activeBytes = localBytes ?? pdfBytes;
  const activeName = localBytes ? localName : docName || 'documento.pdf';
  const activePageCount = localBytes ? localPageCount : pageCount;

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
    if (open && !localBytes) {
      setRangeInput(pageCount > 1 ? `1-${pageCount}` : '1');
    }
    if (!open) {
      setLocalBytes(null);
      setLocalName('');
      setLocalPageCount(0);
    }
  }, [open, pageCount, localBytes]);

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const count = doc.getPageCount();
      setLocalBytes(bytes);
      setLocalName(file.name);
      setLocalPageCount(count);
      setRangeInput(count > 1 ? `1-${count}` : '1');
    } catch {
      onNotify('PDF non leggibile', 'Impossibile leggere il numero di pagine.', 'warning');
    }
  };

  const parsedRange =
    activeBytes && activePageCount > 0 ? parsePageRange(rangeInput, activePageCount) : { indices: [] };

  const handleExtractRange = async (action: 'open' | 'download') => {
    if (!activeBytes) return;
    if (parsedRange.error || parsedRange.indices.length === 0) {
      onNotify('Intervallo non valido', parsedRange.error || 'Controlla le pagine indicate.', 'warning');
      return;
    }
    setProcessing(true);
    try {
      const extracted = await extractPdfPages(activeBytes, parsedRange.indices);
      if (action === 'open') {
        const nextName = `${stripFileExtension(activeName)}_estratto.pdf`;
        onApplyToDocument(extracted, nextName);
        onNotify('Pagine estratte', `Nuovo PDF pronto con ${parsedRange.indices.length} pagine.`, 'success');
        onClose();
      } else {
        const outName = `${stripFileExtension(activeName)}_estratto.pdf`;
        downloadBytes(extracted, outName, 'application/pdf');
        onNotify('Download avviato', `Salvato come ${outName}.`, 'success');
      }
    } catch {
      onNotify('Errore estrazione', 'Non riesco a estrarre le pagine selezionate.', 'warning');
    } finally {
      setProcessing(false);
    }
  };

  const handleSplitAllZip = async () => {
    if (!activeBytes) return;
    setProcessing(true);
    try {
      const { zipBytes, pageCount: splitCount } = await splitPdfToZip(activeBytes, activeName);
      const outName = `${stripFileExtension(activeName)}_pagine.zip`;
      downloadBytes(zipBytes, outName, 'application/zip');
      onNotify('Divisione completata', `${splitCount} file PDF salvati in ${outName}.`, 'success');
    } catch {
      onNotify('Errore divisione', 'Non riesco a dividere il documento.', 'warning');
    } finally {
      setProcessing(false);
    }
  };

  const handleAddNumbers = async (action: 'apply' | 'download') => {
    if (!activeBytes) return;
    setProcessing(true);
    try {
      const numbered = await addPageNumbersToPdf(activeBytes, {
        template,
        vertical,
        horizontal,
        fontSize,
        color,
      });
      if (action === 'apply') {
        onApplyToDocument(numbered, localBytes ? localName : undefined);
        onNotify('Numerazione applicata', 'I numeri di pagina sono stati fusi nel PDF.', 'success');
        onClose();
      } else {
        const outName = `${stripFileExtension(activeName)}_numerato.pdf`;
        downloadBytes(numbered, outName, 'application/pdf');
        onNotify('Download avviato', `Salvato come ${outName}.`, 'success');
      }
    } catch {
      onNotify('Errore numerazione', 'Non riesco a numerare questo PDF.', 'warning');
    } finally {
      setProcessing(false);
    }
  };

  const previewLabel = formatPageNumberTemplate(template, 1, Math.max(1, activePageCount));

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
            aria-label="Dividi e numera pagine"
            data-testid="organize-pages-modal"
            className="w-full max-w-lg max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Dividi e numera pagine
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {activeBytes
                      ? `${activeName} · ${activePageCount} ${activePageCount === 1 ? 'pagina' : 'pagine'}`
                      : 'Seleziona un PDF dal dispositivo'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi dividi e numera"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {activeBytes ? 'Documento pronto per la riorganizzazione.' : 'Nessun documento aperto.'}
              </span>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeBytes ? 'Cambia PDF' : 'Scegli PDF'}
              </button>
            </div>

            {/* Segmented Mode */}
            <div className="mt-4 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="organize-mode-split"
                onClick={() => setMode('split')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'split'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" />
                Estrai / Dividi
              </button>
              <button
                type="button"
                data-testid="organize-mode-numbers"
                onClick={() => setMode('numbers')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'numbers'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                Numerazione pagine
              </button>
            </div>

            {mode === 'split' ? (
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="org-range-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Intervallo pagine da estrarre
                  </label>
                  <input
                    id="org-range-input"
                    type="text"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    placeholder="Es. 1-3, 5"
                    className="w-full h-9 px-3 rounded-xl text-sm font-mono tabular-nums bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                  />
                  {activeBytes && (
                    <p
                      className={`mt-1 text-[11px] ${
                        parsedRange.error
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {parsedRange.error
                        ? parsedRange.error
                        : `Pagine selezionate: ${parsedRange.indices.map((i) => i + 1).join(', ')}`}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!activeBytes || processing || Boolean(parsedRange.error)}
                    onClick={() => void handleExtractRange('open')}
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    Estrai e apri
                  </button>
                  <button
                    type="button"
                    disabled={!activeBytes || processing || Boolean(parsedRange.error)}
                    onClick={() => void handleExtractRange('download')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Scarica estratto
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Dividi ogni pagina in un PDF separato
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Scarica tutti i file singoli in un archivio .zip.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!activeBytes || processing}
                    onClick={() => void handleSplitAllZip()}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-900/12 dark:border-white/14 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] whitespace-nowrap shrink-0 disabled:opacity-45"
                  >
                    Dividi in .zip
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="org-num-tpl" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Formato testo (usa {'{n}'} e {'{total}'})
                  </label>
                  <input
                    id="org-num-tpl"
                    type="text"
                    maxLength={40}
                    value={template}
                    onChange={(e) => setTemplate(e.target.value)}
                    placeholder="Pagina {n} di {total}"
                    className="w-full h-9 px-3 rounded-xl text-sm bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Altezza
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                      {(
                        [
                          { id: 'top', label: 'In alto' },
                          { id: 'bottom', label: 'In basso' },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVertical(v.id)}
                          className={`py-1.5 rounded-md text-xs font-semibold ${
                            vertical === v.id
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Allineamento
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                      {(
                        [
                          { id: 'left', label: 'Sx' },
                          { id: 'center', label: 'Centro' },
                          { id: 'right', label: 'Dx' },
                        ] as const
                      ).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setHorizontal(h.id)}
                          className={`py-1.5 rounded-md text-[11px] font-semibold ${
                            horizontal === h.id
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="org-num-size" className="font-semibold text-slate-700 dark:text-slate-200">
                        Dimensione testo
                      </label>
                      <span className="font-mono tabular-nums text-slate-500">{fontSize} pt</span>
                    </div>
                    <input
                      id="org-num-size"
                      type="range"
                      min={8}
                      max={18}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-full accent-[var(--accent-blue)]"
                    />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Colore
                    </span>
                    <input
                      type="color"
                      aria-label="Colore numeri di pagina"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-9 h-8 rounded-lg border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent"
                    />
                  </div>
                </div>

                {/* Tiny preview bar */}
                <div
                  className={`px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs flex ${
                    horizontal === 'left'
                      ? 'justify-start'
                      : horizontal === 'right'
                        ? 'justify-end'
                        : 'justify-center'
                  }`}
                  aria-hidden="true"
                >
                  <span style={{ color, fontSize: `${Math.min(14, Math.max(10, fontSize))}px` }}>
                    {previewLabel}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    disabled={!activeBytes || processing}
                    onClick={() => void handleAddNumbers('download')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Scarica PDF
                  </button>
                  <button
                    type="button"
                    disabled={!activeBytes || processing}
                    onClick={() => void handleAddNumbers('apply')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    {processing ? 'Applicazione...' : 'Applica al documento'}
                  </button>
                </div>
              </div>
            )}
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
