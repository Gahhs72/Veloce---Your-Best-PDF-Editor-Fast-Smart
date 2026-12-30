import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  stripFileExtension,
  type ExportImageDpi,
  type ExportImageFormat,
} from '../utils/brightPdfHelpers';
import { imagesToPdf } from '../utils/brightPdfOps';
import {
  downloadBytes,
  downloadTextFile,
  extractTextFromPdf,
  packageImagesToZip,
  pdfToImages,
  readImageFileForPdf,
  type RenderedPdfImage,
} from '../utils/brightPdfBrowser';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface ConvertPdfModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  onClose: () => void;
  onOpenGeneratedPdf: (bytes: Uint8Array, name: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

type ConvertMode = 'pdf_to_images' | 'images_to_pdf' | 'pdf_to_text';

interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
}

export const ConvertPdfModal: React.FC<ConvertPdfModalProps> = ({
  open,
  pdfBytes,
  docName,
  onClose,
  onOpenGeneratedPdf,
  onNotify,
  sampleProviderRef,
}) => {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const imagesInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<ConvertMode>('pdf_to_images');
  const [localPdfBytes, setLocalPdfBytes] = useState<Uint8Array | null>(null);
  const [localDocName, setLocalDocName] = useState('');

  // PDF -> Images state
  const [imgFormat, setImgFormat] = useState<ExportImageFormat>('png');
  const [imgDpi, setImgDpi] = useState<ExportImageDpi>(150);
  const [renderedImages, setRenderedImages] = useState<RenderedPdfImage[]>([]);

  // Images -> PDF state
  const [queuedImages, setQueuedImages] = useState<QueuedImage[]>([]);

  // PDF -> Text state
  const [extractedText, setExtractedText] = useState('');
  const [hasExtracted, setHasExtracted] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');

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
      setRenderedImages([]);
      setExtractedText('');
      setHasExtracted(false);
      setProgressText('');
    }
  }, [open]);

  const queuedImagesRef = useRef<QueuedImage[]>([]);
  queuedImagesRef.current = queuedImages;
  useEffect(() => {
    return () => {
      for (const item of queuedImagesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const handleSelectPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Formato non valido', 'Seleziona un file PDF (.pdf).', 'warning');
      return;
    }
    const buf = await file.arrayBuffer();
    setLocalPdfBytes(new Uint8Array(buf));
    setLocalDocName(file.name);
    setRenderedImages([]);
    setExtractedText('');
    setHasExtracted(false);
  };

  const handleAddImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: QueuedImage[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      next.push({
        id: `qimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    if (next.length > 0) {
      setQueuedImages((prev) => [...prev, ...next]);
    }
  };

  const moveQueuedImage = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    setQueuedImages((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeQueuedImage = (id: string) => {
    setQueuedImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const runPdfToImages = async () => {
    if (!activeBytes) {
      onNotify('Nessun PDF selezionato', 'Apri un documento o scegline uno dal dispositivo.', 'warning');
      return;
    }
    setProcessing(true);
    setRenderedImages([]);
    try {
      const imgs = await pdfToImages(activeBytes, activeName, imgFormat, imgDpi, (cur, total) => {
        setProgressText(`Conversione pagina ${cur} di ${total}...`);
      });
      setRenderedImages(imgs);
      onNotify('Conversione pronta', `Create ${imgs.length} immagini ${imgFormat.toUpperCase()}.`, 'success');
    } catch {
      onNotify('Errore conversione', 'Impossibile convertire le pagine di questo PDF.', 'warning');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const downloadImagesZip = async () => {
    if (renderedImages.length === 0) return;
    setProcessing(true);
    setProgressText('Creazione archivio ZIP...');
    try {
      const zipBytes = await packageImagesToZip(renderedImages);
      const outName = `${stripFileExtension(activeName)}_immagini.zip`;
      downloadBytes(zipBytes, outName, 'application/zip');
      onNotify('Archivio pronto', `Scaricato ${outName}.`, 'success');
    } catch {
      onNotify('Errore ZIP', 'Non riesco a creare l’archivio ZIP.', 'warning');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const runImagesToPdf = async (action: 'open' | 'download') => {
    if (queuedImages.length === 0) {
      onNotify('Nessuna immagine', 'Aggiungi almeno un’immagine PNG, JPEG o WebP.', 'warning');
      return;
    }
    setProcessing(true);
    try {
      const prepared = [];
      for (let i = 0; i < queuedImages.length; i++) {
        setProgressText(`Elaborazione immagine ${i + 1} di ${queuedImages.length}...`);
        prepared.push(await readImageFileForPdf(queuedImages[i].file));
      }
      const outBytes = await imagesToPdf(prepared);
      const outName = 'immagini_unite.pdf';
      if (action === 'open') {
        onOpenGeneratedPdf(outBytes, outName);
        onNotify('PDF creato', `Aperto ${outName} con ${prepared.length} pagine.`, 'success');
        onClose();
      } else {
        downloadBytes(outBytes, outName, 'application/pdf');
        onNotify('Download avviato', `Salvato come ${outName}.`, 'success');
      }
    } catch {
      onNotify('Errore creazione PDF', 'Verifica che le immagini siano valide.', 'warning');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const runPdfToText = async () => {
    if (!activeBytes) {
      onNotify('Nessun PDF selezionato', 'Apri un documento o scegline uno dal dispositivo.', 'warning');
      return;
    }
    setProcessing(true);
    try {
      const res = await extractTextFromPdf(activeBytes, (cur, total) => {
        setProgressText(`Lettura testo pagina ${cur} di ${total}...`);
      });
      setExtractedText(res.text);
      setHasExtracted(true);
      onNotify(
        'Testo estratto',
        res.charCount > 0
          ? `Estratti ${res.charCount.toLocaleString('it-IT')} caratteri da ${res.pageCount} pagine.`
          : 'Nessun testo selezionabile trovato nel PDF.',
        res.charCount > 0 ? 'success' : 'info'
      );
    } catch {
      onNotify('Errore estrazione', 'Impossibile leggere il testo da questo PDF.', 'warning');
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
            ref={imagesInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddImages(e.target.files);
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
            aria-label="Converti PDF"
            data-testid="convert-pdf-modal"
            className="w-full max-w-xl max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Converti PDF
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    PDF ↔ Immagini e testo selezionabile in locale
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi conversioni"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3 Modes */}
            <div className="mt-4 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'pdf_to_images', label: 'PDF → Immagini', icon: ImageIcon },
                  { id: 'images_to_pdf', label: 'Immagini → PDF', icon: Upload },
                  { id: 'pdf_to_text', label: 'PDF → Testo', icon: FileText },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`convert-mode-${tab.id}`}
                    onClick={() => setMode(tab.id)}
                    className={`inline-flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {mode !== 'images_to_pdf' && (
              <div className="mt-4 flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {activeBytes ? activeName : 'Nessun PDF selezionato'}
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
            )}

            {mode === 'pdf_to_images' && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Formato
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                      {(['png', 'jpeg'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setImgFormat(fmt);
                            setRenderedImages([]);
                          }}
                          className={`py-1.5 rounded-md text-xs font-semibold uppercase ${
                            imgFormat === fmt
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Qualità
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                      {([150, 300] as const).map((dpi) => (
                        <button
                          key={dpi}
                          type="button"
                          onClick={() => {
                            setImgDpi(dpi);
                            setRenderedImages([]);
                          }}
                          className={`py-1.5 rounded-md text-[11px] font-semibold tabular-nums ${
                            imgDpi === dpi
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {dpi === 150 ? 'Std 150' : 'Alta 300'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {progressText && (
                  <p className="text-xs text-[#0066E0] dark:text-blue-300 font-medium">
                    {progressText}
                  </p>
                )}

                {renderedImages.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {renderedImages.length} {renderedImages.length === 1 ? 'pagina pronta' : 'pagine pronte'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void downloadImagesZip()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-blue)] text-white hover:bg-[var(--accent-blue-hover)]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Scarica tutto (.zip)
                      </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto glass-scroll p-0.5">
                      {renderedImages.map((img) => (
                        <div
                          key={img.pageNumber}
                          className="rounded-lg border border-slate-900/10 dark:border-white/10 overflow-hidden bg-white dark:bg-slate-900 flex flex-col"
                        >
                          <img
                            src={img.dataUrl}
                            alt={`Pagina ${img.pageNumber}`}
                            className="w-full h-20 object-cover bg-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => downloadBytes(img.bytes, img.filename, img.mimeType)}
                            className="py-1 text-[10.5px] font-semibold text-[#0066E0] dark:text-blue-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] tabular-nums"
                          >
                            Pag. {img.pageNumber} ↓
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex justify-end">
                  <button
                    type="button"
                    disabled={!activeBytes || processing}
                    onClick={() => void runPdfToImages()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    {processing ? 'Conversione...' : 'Converti pagine'}
                  </button>
                </div>
              </div>
            )}

            {mode === 'images_to_pdf' && (
              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  onClick={() => imagesInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-xl border border-dashed border-slate-400/70 dark:border-slate-500/70 hover:border-[var(--accent-blue)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4 text-[var(--accent-blue)]" />
                  Aggiungi immagini PNG, JPEG o WebP
                </button>

                {queuedImages.length > 0 ? (
                  <div className="max-h-52 overflow-y-auto glass-scroll space-y-1.5 pr-0.5">
                    {queuedImages.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04]"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-9 h-9 rounded-md object-cover shrink-0 bg-slate-100"
                        />
                        <span className="min-w-0 flex-1 text-xs font-medium truncate">
                          {idx + 1}. {item.file.name}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveQueuedImage(idx, -1)}
                            aria-label={`Sposta su ${item.file.name}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queuedImages.length - 1}
                            onClick={() => moveQueuedImage(idx, 1)}
                            aria-label={`Sposta giù ${item.file.name}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQueuedImage(item.id)}
                            aria-label={`Rimuovi ${item.file.name}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center text-rose-600 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                    Le immagini verranno ordinate e unite in un unico PDF A4.
                  </p>
                )}

                {progressText && (
                  <p className="text-xs text-[#0066E0] dark:text-blue-300 font-medium">
                    {progressText}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    disabled={queuedImages.length === 0 || processing}
                    onClick={() => void runImagesToPdf('download')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] disabled:opacity-45"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Scarica PDF
                  </button>
                  <button
                    type="button"
                    disabled={queuedImages.length === 0 || processing}
                    onClick={() => void runImagesToPdf('open')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    Crea e apri nell&apos;editor
                  </button>
                </div>
              </div>
            )}

            {mode === 'pdf_to_text' && (
              <div className="mt-4 space-y-3">
                {progressText && (
                  <p className="text-xs text-[#0066E0] dark:text-blue-300 font-medium">
                    {progressText}
                  </p>
                )}
                {hasExtracted && (
                  <textarea
                    readOnly
                    value={extractedText || 'Nessun testo selezionabile trovato in questo PDF.'}
                    rows={7}
                    aria-label="Testo estratto dal PDF"
                    className="w-full rounded-xl p-3 text-xs font-mono leading-relaxed bg-white/85 dark:bg-slate-950/60 border border-slate-900/12 dark:border-white/12 resize-none focus:outline-none"
                  />
                )}
                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap justify-end gap-2">
                  {extractedText && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(extractedText);
                          onNotify('Copiato', 'Testo copiato negli appunti.', 'info');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copia
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(extractedText, `${stripFileExtension(activeName)}.txt`)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Scarica .txt
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={!activeBytes || processing}
                    onClick={() => void runPdfToText()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                  >
                    {processing ? 'Estrazione...' : 'Estrai testo'}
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
