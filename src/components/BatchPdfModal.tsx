import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import JSZip from 'jszip';
import { Download, Droplets, Files, Minimize2, Trash2, Upload, X } from 'lucide-react';
import {
  COMPRESSION_PROFILES,
  buildZipEntryName,
  formatBytesIt,
  type CompressionProfile,
  type WatermarkAngle,
  type WatermarkPosition,
} from '../utils/brightPdfHelpers';
import { applyTextWatermarkToPdf } from '../utils/brightPdfOps';
import { compressPdfWithProfile, downloadBytes } from '../utils/brightPdfBrowser';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface BatchPdfModalProps {
  open: boolean;
  onClose: () => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

interface BatchFileItem {
  id: string;
  file: File;
}

export const BatchPdfModal: React.FC<BatchPdfModalProps> = ({
  open,
  onClose,
  onNotify,
  sampleProviderRef,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<BatchFileItem[]>([]);
  const [operation, setOperation] = useState<'watermark' | 'compress'>('compress');

  // Watermark options
  const [wmText, setWmText] = useState('RISERVATO');
  const [wmColor, setWmColor] = useState('#64748B');
  const [wmOpacity, setWmOpacity] = useState(0.28);
  const [wmAngle, setWmAngle] = useState<WatermarkAngle>(-45);
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('center');

  // Compression options
  const [compProfile, setCompProfile] = useState<CompressionProfile>('balanced');

  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');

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

  const handleAddFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const added: BatchFileItem[] = [];
    for (const file of Array.from(list)) {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') continue;
      added.push({
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
      });
    }
    if (added.length === 0) {
      onNotify('Nessun PDF valido', 'Seleziona uno o più file .pdf.', 'warning');
      return;
    }
    setFiles((prev) => [...prev, ...added]);
  };

  const runBatch = async () => {
    if (files.length === 0) {
      onNotify('Aggiungi almeno un PDF', 'Carica uno o più file per avviare l’elaborazione.', 'warning');
      return;
    }
    if (operation === 'watermark' && !wmText.trim()) {
      onNotify('Testo mancante', 'Inserisci il testo della filigrana.', 'warning');
      return;
    }

    setProcessing(true);
    const zip = new JSZip();
    let okCount = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const item = files[i];
        setProgressText(`Elaborazione ${i + 1} di ${files.length}: ${item.file.name}`);
        const buf = await item.file.arrayBuffer();
        const bytes = new Uint8Array(buf);

        const processed =
          operation === 'watermark'
            ? await applyTextWatermarkToPdf(bytes, {
                text: wmText.trim(),
                color: wmColor,
                fontSize: 44,
                opacity: wmOpacity,
                angle: wmAngle,
                position: wmPosition,
              })
            : await compressPdfWithProfile(bytes, compProfile);

        const suffix = operation === 'watermark' ? 'filigrana' : 'compresso';
        zip.file(buildZipEntryName(item.file.name, suffix, 'pdf'), processed);
        okCount += 1;
      }

      setProgressText('Creazione archivio ZIP...');
      const zipBytes = await zip.generateAsync({ type: 'uint8array' });
      const zipName =
        operation === 'watermark' ? 'pdf_con_filigrana.zip' : 'pdf_compressi.zip';
      downloadBytes(zipBytes, zipName, 'application/zip');
      onNotify('Elaborazione completata', `${okCount} file elaborati e salvati in ${zipName}.`, 'success');
    } catch {
      onNotify('Errore elaborazione', 'Uno o più PDF potrebbero essere protetti o danneggiati.', 'warning');
    } finally {
      setProcessing(false);
      setProgressText('');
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
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddFiles(e.target.files);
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
            aria-label="Elaborazione multipla PDF"
            data-testid="batch-pdf-modal"
            className="w-full max-w-lg max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Files className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Elaborazione multipla (Batch)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Applica la stessa azione a più PDF e scarica un unico .zip
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi elaborazione multipla"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* File uploader */}
            <div className="mt-4">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-400/70 dark:border-slate-500/70 hover:border-[var(--accent-blue)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4 text-[var(--accent-blue)]" />
                Aggiungi più file PDF
              </button>

              {files.length > 0 && (
                <div className="mt-2.5 max-h-36 overflow-y-auto glass-scroll space-y-1 pr-0.5">
                  {files.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.05] text-xs"
                    >
                      <span className="truncate font-medium min-w-0 flex-1">
                        {item.file.name}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                        {formatBytesIt(item.file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((f) => f.id !== item.id))}
                        aria-label={`Rimuovi ${item.file.name}`}
                        className="w-6 h-6 rounded flex items-center justify-center text-rose-600 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Operation switch */}
            <div className="mt-4 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setOperation('compress')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  operation === 'compress'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Compressione
              </button>
              <button
                type="button"
                onClick={() => setOperation('watermark')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  operation === 'watermark'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Droplets className="w-3.5 h-3.5" />
                Filigrana testo
              </button>
            </div>

            {operation === 'compress' ? (
              <div className="mt-3.5 grid grid-cols-3 gap-1.5">
                {COMPRESSION_PROFILES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCompProfile(p.id)}
                    className={`p-2.5 rounded-xl border text-center transition-colors ${
                      compProfile === p.id
                        ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/[0.08]'
                        : 'border-slate-900/10 dark:border-white/10 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      {p.label}
                    </span>
                    <span className="block text-[10.5px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {p.dpi ? `${p.dpi} DPI` : 'Lossless'}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-3.5 space-y-3">
                <input
                  type="text"
                  maxLength={40}
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  placeholder="Testo filigrana (es. RISERVATO)"
                  aria-label="Testo filigrana per batch"
                  className="w-full h-9 px-3 rounded-xl text-sm bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Colore filigrana batch"
                      value={wmColor}
                      onChange={(e) => setWmColor(e.target.value)}
                      className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent"
                    />
                    <span className="font-mono tabular-nums text-slate-500">
                      {Math.round(wmOpacity * 100)}%
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={80}
                      value={Math.round(wmOpacity * 100)}
                      onChange={(e) => setWmOpacity(Number(e.target.value) / 100)}
                      aria-label="Opacità filigrana batch"
                      className="w-20 accent-[var(--accent-blue)]"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                    {([-45, 0, 45] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setWmAngle(deg)}
                        className={`px-2 py-1 rounded text-[10.5px] font-mono font-semibold ${
                          wmAngle === deg ? 'bg-white dark:bg-slate-800 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                  <select
                    value={wmPosition}
                    onChange={(e) => setWmPosition(e.target.value as WatermarkPosition)}
                    aria-label="Posizione filigrana batch"
                    className="h-7 px-2 rounded-lg text-[11px] bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15"
                  >
                    <option value="center">Centro</option>
                    <option value="header">In alto</option>
                    <option value="footer">In basso</option>
                    <option value="grid">Griglia</option>
                  </select>
                </div>
              </div>
            )}

            {progressText && (
              <p className="mt-3 text-xs text-[#0066E0] dark:text-blue-300 font-medium truncate">
                {progressText}
              </p>
            )}

            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex justify-end">
              <button
                type="button"
                disabled={files.length === 0 || processing}
                onClick={() => void runBatch()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                {processing
                  ? 'Elaborazione...'
                  : `Elabora ${files.length || ''} PDF (.zip)`}
              </button>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
