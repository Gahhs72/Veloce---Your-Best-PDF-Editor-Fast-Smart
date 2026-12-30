import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eraser, PenTool, Type, Upload, X } from 'lucide-react';
import type { SavedSignature } from '../types/pdf';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface SignatureModalProps {
  open: boolean;
  savedSignatures: SavedSignature[];
  canSaveLibrary?: boolean;
  onClose: () => void;
  onApplySignature: (sig: SavedSignature, options?: { saveToLibrary?: boolean }) => void;
  onDeleteSavedSignature?: (id: string) => void;
  onRequireUpgrade?: () => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

const PEN_COLORS = [
  { id: '#0F172A', label: 'Nero grafite' },
  { id: '#1D4ED8', label: 'Blu inchiostro' },
  { id: '#0F766E', label: 'Verde petrolio' },
];

export const SignatureModal: React.FC<SignatureModalProps> = ({
  open,
  savedSignatures,
  canSaveLibrary = false,
  onClose,
  onApplySignature,
  onDeleteSavedSignature,
  onRequireUpgrade,
  sampleProviderRef,
}) => {
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [penColor, setPenColor] = useState('#0F172A');
  const [typedName, setTypedName] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [hasInk, setHasInk] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || mode !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(440 * dpr);
    canvas.height = Math.round(170 * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, 440, 170);
    }
    setHasInk(false);
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 440,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 170,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = getCanvasPt(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPt(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPtRef.current = pt;
    if (!hasInk) setHasInk(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    setHasInk(false);
  };

  const handleSave = (saveToLibrary = canSaveLibrary) => {
    const labelTrimmed = customLabel.trim();
    if (mode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasInk) return;
      const sig: SavedSignature = {
        id: `sig-${Date.now()}`,
        label: labelTrimmed || 'Firma autografa',
        dataUrl: canvas.toDataURL('image/png'),
        createdAtMs: Date.now(),
      };
      onApplySignature(sig, { saveToLibrary });
      setCustomLabel('');
      onClose();
      return;
    }

    const clean = typedName.trim();
    if (!clean) return;
    const offscreen = document.createElement('canvas');
    offscreen.width = 640;
    offscreen.height = 200;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 640, 200);
    ctx.fillStyle = penColor;
    ctx.font = 'italic 600 58px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(clean, 320, 100, 600);

    const sig: SavedSignature = {
      id: `sig-${Date.now()}`,
      label: labelTrimmed || clean,
      dataUrl: offscreen.toDataURL('image/png'),
      createdAtMs: Date.now(),
    };
    onApplySignature(sig, { saveToLibrary });
    setCustomLabel('');
    onClose();
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;

      const finalize = (dataUrl: string) => {
        const sig: SavedSignature = {
          id: `sig-${Date.now()}`,
          label: customLabel.trim() || file.name.replace(/\.[^.]+$/, '') || 'Firma',
          dataUrl,
          createdAtMs: Date.now(),
        };
        onApplySignature(sig, { saveToLibrary: canSaveLibrary });
        setCustomLabel('');
        onClose();
      };

      if (
        rawUrl.startsWith('data:image/png') ||
        rawUrl.startsWith('data:image/jpeg') ||
        rawUrl.startsWith('data:image/jpg')
      ) {
        finalize(rawUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.naturalWidth || 440);
        canvas.height = Math.max(1, img.naturalHeight || 170);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          finalize(canvas.toDataURL('image/png'));
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-sm"
          onClick={onClose}
        >
          <LiquidGlass
            variant="popup"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
            role="dialog"
            aria-modal="true"
            aria-label="Crea o scegli firma"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#0066e0]/12 text-[#0066e0] dark:text-blue-400 flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white leading-tight">
                    La tua firma
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Disegna, scrivi o carica una foto della tua firma.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi finestra firma"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode tabs + color swatches */}
            <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="p-1 rounded-2xl bg-slate-900/5 dark:bg-white/10 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMode('draw')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    mode === 'draw'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Disegna
                </button>
                <button
                  type="button"
                  onClick={() => setMode('type')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    mode === 'type'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Scrivi
                </button>
              </div>

              <div className="flex items-center gap-2">
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={c.label}
                    onClick={() => setPenColor(c.id)}
                    style={{ backgroundColor: c.id }}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      penColor === c.id
                        ? 'ring-2 ring-blue-600 ring-offset-2 scale-110'
                        : 'ring-1 ring-black/15'
                    }`}
                  />
                ))}
              </div>
            </div>

            {mode === 'draw' ? (
              <div className="mt-4 relative rounded-2xl bg-white border border-slate-900/10 overflow-hidden shadow-inner">
                <canvas
                  ref={canvasRef}
                  aria-label="Area disegno firma"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-[170px] touch-none cursor-crosshair block"
                />
                {!hasInk && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                    Firma qui con il mouse o il dito
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  <Eraser className="w-3 h-3" />
                  Cancella
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Scrivi nome e cognome..."
                  aria-label="Scrivi il tuo nome"
                  className="w-full px-4 py-3 rounded-2xl bg-white/80 dark:bg-slate-950/60 border border-slate-900/10 dark:border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="h-24 rounded-2xl bg-white border border-slate-900/10 flex items-center justify-center px-4">
                  <span
                    style={{ color: penColor }}
                    className="font-serif italic text-3xl truncate"
                  >
                    {typedName.trim() || 'Anteprima firma'}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-3">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Nome firma {canSaveLibrary ? '(per salvarla nella libreria)' : '(opzionale)'}
              </label>
              <input
                type="text"
                maxLength={32}
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Es. Firma ufficiale, Sigla..."
                className="w-full h-9 px-3 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-900/12 dark:border-white/15 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/50"
              />
            </div>

            {canSaveLibrary ? (
              savedSignatures.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Firme salvate ({savedSignatures.length}/5)
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {savedSignatures.slice(0, 5).map((s) => (
                      <div key={s.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            onApplySignature(s, { saveToLibrary: true });
                            onClose();
                          }}
                          title={s.label}
                          className="w-full h-14 rounded-2xl bg-white border border-slate-900/10 p-1.5 hover:ring-2 hover:ring-[var(--accent-blue)] transition-all flex flex-col items-center justify-center"
                        >
                          <img
                            src={s.dataUrl}
                            alt={s.label}
                            className="w-full h-8 object-contain"
                          />
                          <span className="text-[10px] text-slate-600 truncate w-full text-center">
                            {s.label}
                          </span>
                        </button>
                        {onDeleteSavedSignature && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSavedSignature(s.id);
                            }}
                            aria-label={`Rimuovi firma ${s.label}`}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : (
              onRequireUpgrade && (
                <div className="mt-3 px-3 py-2 rounded-xl bg-sky-500/8 dark:bg-sky-400/10 border border-sky-500/20 flex items-center justify-between gap-2 text-[11.5px] text-slate-700 dark:text-slate-200">
                  <span>Salva fino a 5 firme riutilizzabili con Ultra Light.</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireUpgrade();
                    }}
                    className="font-semibold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Scopri
                  </button>
                </div>
              )
            )}

            <div className="mt-5 flex items-center justify-between gap-3">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Carica immagine
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-2xl text-xs font-semibold bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(canSaveLibrary)}
                  disabled={mode === 'draw' ? !hasInk : !typedName.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] disabled:opacity-45 text-white transition-colors"
                >
                  {canSaveLibrary ? 'Salva e inserisci' : 'Inserisci firma'}
                </button>
              </div>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
