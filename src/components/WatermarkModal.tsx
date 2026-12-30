import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Droplets, Image as ImageIcon, Type, Upload, X } from 'lucide-react';
import {
  WATERMARK_ANGLES,
  stripFileExtension,
  type WatermarkAngle,
  type WatermarkPosition,
} from '../utils/brightPdfHelpers';
import {
  applyImageWatermarkToPdf,
  applyTextWatermarkToPdf,
} from '../utils/brightPdfOps';
import { downloadBytes, readImageFileForPdf } from '../utils/brightPdfBrowser';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface WatermarkModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

const POSITION_OPTIONS: Array<{ id: WatermarkPosition; label: string }> = [
  { id: 'center', label: 'Centro' },
  { id: 'header', label: 'In alto' },
  { id: 'footer', label: 'In basso' },
  { id: 'grid', label: 'Griglia' },
];

const COLOR_PRESETS = ['#64748B', '#DC2626', '#0066E0', '#0F172A', '#059669'];

export const WatermarkModal: React.FC<WatermarkModalProps> = ({
  open,
  pdfBytes,
  docName,
  onClose,
  onApplyToDocument,
  onNotify,
  sampleProviderRef,
}) => {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [localPdfBytes, setLocalPdfBytes] = useState<Uint8Array | null>(null);
  const [localDocName, setLocalDocName] = useState('');

  const [text, setText] = useState('RISERVATO');
  const [color, setColor] = useState('#64748B');
  const [fontSize, setFontSize] = useState(46);
  const [opacity, setOpacity] = useState(0.28);
  const [angle, setAngle] = useState<WatermarkAngle>(-45);
  const [position, setPosition] = useState<WatermarkPosition>('center');

  const [imgBytes, setImgBytes] = useState<Uint8Array | null>(null);
  const [imgMime, setImgMime] = useState<'image/png' | 'image/jpeg'>('image/png');
  const [imgPreviewUrl, setImgPreviewUrl] = useState<string | null>(null);
  const [imgScale, setImgScale] = useState(0.35);

  const [processing, setProcessing] = useState(false);

  const activeBytes = localPdfBytes ?? pdfBytes;
  const activeName = localPdfBytes ? localDocName : docName || 'documento.pdf';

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
      setLocalPdfBytes(null);
      setLocalDocName('');
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
    };
  }, [imgPreviewUrl]);

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalPdfBytes(new Uint8Array(buf));
    setLocalDocName(file.name);
  };

  const handleSelectLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify('Formato non valido', 'Carica un’immagine PNG o JPEG.', 'warning');
      return;
    }
    try {
      const prepared = await readImageFileForPdf(file);
      setImgBytes(prepared.bytes);
      setImgMime(prepared.mimeType);
      if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
      setImgPreviewUrl(URL.createObjectURL(file));
    } catch {
      onNotify('Immagine non leggibile', 'Prova con un file PNG o JPEG valido.', 'warning');
    }
  };

  const runWatermark = async (action: 'apply' | 'download') => {
    if (!activeBytes) {
      onNotify('Nessun PDF selezionato', 'Apri un documento o scegline uno dal dispositivo.', 'warning');
      return;
    }
    if (mode === 'text' && !text.trim()) {
      onNotify('Testo mancante', 'Inserisci il testo della filigrana.', 'warning');
      return;
    }
    if (mode === 'image' && !imgBytes) {
      onNotify('Logo mancante', 'Carica un’immagine PNG o JPEG per la filigrana.', 'warning');
      return;
    }

    setProcessing(true);
    try {
      const outBytes =
        mode === 'text'
          ? await applyTextWatermarkToPdf(activeBytes, {
              text: text.trim(),
              color,
              fontSize,
              opacity,
              angle,
              position,
            })
          : await applyImageWatermarkToPdf(activeBytes, {
              imageBytes: imgBytes!,
              mimeType: imgMime,
              opacity,
              scale: imgScale,
              position,
              angle,
            });

      if (action === 'apply') {
        onApplyToDocument(outBytes, localPdfBytes ? localDocName : undefined);
        onNotify('Filigrana applicata', 'La filigrana è stata fusa nel documento PDF.', 'success');
        onClose();
      } else {
        const outName = `${stripFileExtension(activeName)}_filigrana.pdf`;
        downloadBytes(outBytes, outName, 'application/pdf');
        onNotify('Download avviato', `Salvato come ${outName}.`, 'success');
      }
    } catch {
      onNotify('Errore filigrana', 'Non riesco ad applicare la filigrana a questo PDF.', 'warning');
    } finally {
      setProcessing(false);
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
          <input
            ref={imgInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleSelectLogo(f);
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
            aria-label="Filigrana personalizzata"
            data-testid="watermark-modal"
            className="w-full max-w-xl max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <Droplets className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Filigrana personalizzata
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeBytes ? activeName : 'Nessun PDF aperto · scegline uno'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi filigrana"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* File selector row */}
            <div className="mt-4 flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {activeBytes ? 'Pronto per applicare su tutte le pagine.' : 'Carica un PDF dal dispositivo per iniziare.'}
              </span>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeBytes ? 'Cambia PDF' : 'Scegli PDF'}
              </button>
            </div>

            {/* Segmented Mode Switch */}
            <div className="mt-4 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'text'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                Testo
              </button>
              <button
                type="button"
                onClick={() => setMode('image')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'image'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Immagine / Logo
              </button>
            </div>

            {/* Controls + Mini Preview */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_144px] gap-4">
              <div className="space-y-3.5">
                {mode === 'text' ? (
                  <>
                    <div>
                      <label htmlFor="wm-text-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Testo filigrana
                      </label>
                      <input
                        id="wm-text-input"
                        type="text"
                        maxLength={40}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Es. RISERVATO"
                        className="w-full h-9 px-3 rounded-xl text-sm bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Colore
                      </span>
                      <div className="flex items-center gap-1.5">
                        {COLOR_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            aria-label={`Colore ${c}`}
                            onClick={() => setColor(c)}
                            style={{ backgroundColor: c }}
                            className={`w-6 h-6 rounded-full transition-transform ${
                              color.toUpperCase() === c
                                ? 'ring-2 ring-offset-1 ring-slate-800 dark:ring-white scale-110'
                                : 'ring-1 ring-black/15'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Colore personalizzato filigrana"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0 overflow-hidden"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <label htmlFor="wm-size" className="font-semibold text-slate-700 dark:text-slate-200">
                          Dimensione
                        </label>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {fontSize} pt
                        </span>
                      </div>
                      <input
                        id="wm-size"
                        type="range"
                        min={16}
                        max={96}
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="w-full accent-[var(--accent-blue)]"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-400/70 dark:border-slate-500/70 hover:border-[var(--accent-blue)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 text-[var(--accent-blue)]" />
                      {imgBytes ? 'Sostituisci logo PNG / JPEG' : 'Carica logo PNG / JPEG'}
                    </button>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <label htmlFor="wm-scale" className="font-semibold text-slate-700 dark:text-slate-200">
                          Scala immagine
                        </label>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {Math.round(imgScale * 100)}%
                        </span>
                      </div>
                      <input
                        id="wm-scale"
                        type="range"
                        min={15}
                        max={80}
                        value={Math.round(imgScale * 100)}
                        onChange={(e) => setImgScale(Number(e.target.value) / 100)}
                        className="w-full accent-[var(--accent-blue)]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="wm-opacity" className="font-semibold text-slate-700 dark:text-slate-200">
                      Opacità
                    </label>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {Math.round(opacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min={8}
                    max={90}
                    value={Math.round(opacity * 100)}
                    onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                    className="w-full accent-[var(--accent-blue)]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Angolazione
                  </span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                    {WATERMARK_ANGLES.map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setAngle(deg)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums font-semibold transition-colors ${
                          angle === deg
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Posizione
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {POSITION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPosition(opt.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                          position === opt.id
                            ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]'
                            : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact sheet preview */}
              <div className="hidden sm:flex flex-col items-center justify-center">
                <div
                  className="relative w-full aspect-[1/1.414] rounded-lg bg-white border border-slate-200 shadow-inner overflow-hidden flex items-center justify-center p-2"
                  aria-hidden="true"
                >
                  {position === 'grid' ? (
                    <div className="grid grid-cols-2 grid-rows-3 w-full h-full place-items-center gap-1">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <div
                          key={i}
                          style={{ opacity, transform: `rotate(${-angle}deg)` }}
                          className="flex items-center justify-center"
                        >
                          {mode === 'text' ? (
                            <span
                              style={{ color }}
                              className="text-[8px] font-bold tracking-wide truncate max-w-[54px]"
                            >
                              {text || 'RISERVATO'}
                            </span>
                          ) : imgPreviewUrl ? (
                            <img src={imgPreviewUrl} alt="" className="w-8 h-8 object-contain" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className={`absolute inset-x-0 flex items-center justify-center ${
                        position === 'header'
                          ? 'top-4'
                          : position === 'footer'
                            ? 'bottom-4'
                            : 'inset-y-0'
                      }`}
                    >
                      <div style={{ opacity, transform: `rotate(${-angle}deg)` }}>
                        {mode === 'text' ? (
                          <span
                            style={{ color, fontSize: `${Math.max(10, Math.min(20, fontSize * 0.28))}px` }}
                            className="font-bold tracking-wide whitespace-nowrap"
                          >
                            {text || 'RISERVATO'}
                          </span>
                        ) : imgPreviewUrl ? (
                          <img
                            src={imgPreviewUrl}
                            alt=""
                            style={{ width: `${Math.round(imgScale * 110)}px` }}
                            className="object-contain max-h-24"
                          />
                        ) : (
                          <ImageIcon className="w-7 h-7 text-slate-300" />
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <span className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Anteprima pagina
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
              <button
                type="button"
                disabled={!activeBytes || processing}
                onClick={() => void runWatermark('download')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] text-slate-800 dark:text-slate-100 disabled:opacity-45 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Scarica PDF
              </button>
              <button
                type="button"
                data-testid="watermark-apply-btn"
                disabled={!activeBytes || processing}
                onClick={() => void runWatermark('apply')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45 transition-colors"
              >
                {processing ? 'Applicazione...' : 'Applica al documento'}
              </button>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
