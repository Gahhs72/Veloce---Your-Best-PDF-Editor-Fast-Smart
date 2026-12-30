import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Download, Minimize2, Upload, X } from 'lucide-react';
import {
  COMPRESSION_PROFILES,
  computeCompressionSavingPercent,
  estimateCompressedBytes,
  formatBytesIt,
  stripFileExtension,
  type CompressionProfile,
} from '../utils/brightPdfHelpers';
import { compressPdfWithProfile, downloadBytes } from '../utils/brightPdfBrowser';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface CompressPdfModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const CompressPdfModal: React.FC<CompressPdfModalProps> = ({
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
  const [profile, setProfile] = useState<CompressionProfile>('balanced');
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [resultBytes, setResultBytes] = useState<Uint8Array | null>(null);

  const activeBytes = localBytes ?? pdfBytes;
  const activeName = localBytes ? localName : docName || 'documento.pdf';
  const originalSize = activeBytes?.byteLength ?? 0;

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
      setResultBytes(null);
      setProgressText('');
    }
  }, [open]);

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalBytes(new Uint8Array(buf));
    setLocalName(file.name);
    setResultBytes(null);
  };

  const runCompression = async (action: 'apply' | 'download') => {
    if (!activeBytes) {
      onNotify('Nessun PDF selezionato', 'Apri un documento o scegline uno dal dispositivo.', 'warning');
      return;
    }
    setProcessing(true);
    setProgressText('Preparazione...');
    try {
      const compressed = await compressPdfWithProfile(activeBytes, profile, (cur, total) => {
        setProgressText(
          total > 1 ? `Elaborazione pagina ${cur} di ${total}...` : 'Ottimizzazione struttura...'
        );
      });
      setResultBytes(compressed);
      const savedPct = computeCompressionSavingPercent(originalSize, compressed.byteLength);

      if (action === 'apply') {
        onApplyToDocument(compressed, localBytes ? localName : undefined);
        onNotify(
          'PDF compresso',
          savedPct > 0
            ? `Peso ridotto del ${savedPct}% (${formatBytesIt(compressed.byteLength)}).`
            : `Struttura ottimizzata (${formatBytesIt(compressed.byteLength)}).`,
          'success'
        );
        onClose();
      } else {
        const outName = `${stripFileExtension(activeName)}_compresso.pdf`;
        downloadBytes(compressed, outName, 'application/pdf');
        onNotify(
          'Download avviato',
          `${outName} · ${formatBytesIt(compressed.byteLength)}.`,
          'success'
        );
      }
    } catch {
      onNotify('Compressione non riuscita', 'Controlla che il PDF non sia protetto da password.', 'warning');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const estimatedBytes = estimateCompressedBytes(originalSize, profile);
  const displayAfterBytes = resultBytes?.byteLength ?? estimatedBytes;
  const displaySavingPct = computeCompressionSavingPercent(originalSize, displayAfterBytes);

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
            aria-label="Comprimi PDF"
            data-testid="compress-pdf-modal"
            className="w-full max-w-lg max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Comprimi PDF
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeBytes ? activeName : 'Seleziona un file PDF da ottimizzare'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi compressione"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Weight summary */}
            <div className="mt-4 flex items-center justify-between gap-3 pb-3 border-b border-slate-900/10 dark:border-white/10">
              {activeBytes ? (
                <div className="flex items-center gap-3 text-xs">
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Attuale
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-white">
                      {formatBytesIt(originalSize)}
                    </span>
                  </div>
                  <span className="text-slate-400" aria-hidden="true">→</span>
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {resultBytes ? 'Risultato' : 'Stima'}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-sm text-[#0066E0] dark:text-blue-300">
                      {formatBytesIt(displayAfterBytes)}
                      {displaySavingPct > 0 ? ` (−${displaySavingPct}%)` : ''}
                    </span>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  Nessun documento aperto
                </span>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeBytes ? 'Cambia PDF' : 'Scegli PDF'}
              </button>
            </div>

            {/* 3 Compression Profiles */}
            <div className="mt-4 space-y-2">
              {COMPRESSION_PROFILES.map((item) => {
                const selected = profile === item.id;
                const est = estimateCompressedBytes(originalSize, item.id);
                const estPct = computeCompressionSavingPercent(originalSize, est);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`compress-profile-${item.id}`}
                    aria-pressed={selected}
                    onClick={() => {
                      setProfile(item.id);
                      setResultBytes(null);
                    }}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/[0.08]'
                        : 'border-slate-900/10 dark:border-white/10 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {item.label}
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-blue)]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.shortDesc}
                      </span>
                    </div>
                    {activeBytes && (
                      <div className="text-right shrink-0">
                        <span className="block text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          ~{formatBytesIt(est)}
                        </span>
                        <span className="block text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                          {estPct > 0 ? `−${estPct}%` : 'Opt.'}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {progressText && (
              <p className="mt-3 text-xs text-[#0066E0] dark:text-blue-300 font-medium">
                {progressText}
              </p>
            )}

            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Le modalità Bilanciata e Massima convertono le pagine in immagini compresse per ridurre il peso. Tutto avviene in locale sul tuo dispositivo.
            </p>

            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
              <button
                type="button"
                disabled={!activeBytes || processing}
                onClick={() => void runCompression('download')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] text-slate-800 dark:text-slate-100 disabled:opacity-45 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Scarica PDF
              </button>
              <button
                type="button"
                disabled={!activeBytes || processing}
                onClick={() => void runCompression('apply')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45 transition-colors"
              >
                {processing ? 'Compressione...' : 'Applica al documento'}
              </button>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
