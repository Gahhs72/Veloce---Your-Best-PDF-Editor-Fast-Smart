import { PDFDocument } from 'pdf-lib';

export type BlankSensitivity = 'strict' | 'balanced' | 'aggressive';

export interface BlankSensitivityMeta {
  id: BlankSensitivity;
  label: string;
  description: string;
  maxChars: number;
  minWhitePercent: number;
  ignorePageNumbers: boolean;
}

export const BLANK_SENSITIVITY_OPTIONS: readonly BlankSensitivityMeta[] = [
  {
    id: 'strict',
    label: 'Rigorosa',
    description: 'Solo pagine 100% bianche e prive di testo.',
    maxChars: 0,
    minWhitePercent: 99.85,
    ignorePageNumbers: false,
  },
  {
    id: 'balanced',
    label: 'Bilanciata',
    description: 'Consigliata: ignora lievi aloni o numeri di pagina isolati.',
    maxChars: 4,
    minWhitePercent: 99.2,
    ignorePageNumbers: true,
  },
  {
    id: 'aggressive',
    label: 'Aggressiva',
    description: 'Include scansioni sporche o pagine con pochissimo testo.',
    maxChars: 20,
    minWhitePercent: 97.5,
    ignorePageNumbers: true,
  },
];

export interface AnalyzedPageInfo {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  charCount: number;
  whitePercent: number;
  nonWhiteRatio: number;
  isBlank: boolean;
  reason: string;
  thumbnailUrl?: string;
}

export function getBlankSensitivityMeta(
  sensitivity: BlankSensitivity
): BlankSensitivityMeta {
  return (
    BLANK_SENSITIVITY_OPTIONS.find((s) => s.id === sensitivity) ??
    BLANK_SENSITIVITY_OPTIONS[1]
  );
}

/**
 * Counts meaningful non-whitespace characters, optionally ignoring isolated page number labels
 * like "12", "- 4 -", or "Pagina 3 di 10".
 */
export function countMeaningfulTextChars(
  rawText: string,
  ignoreIsolatedPageNumber = true
): number {
  const trimmed = rawText.trim();
  if (!trimmed) return 0;

  if (
    ignoreIsolatedPageNumber &&
    /^(?:[-–—\s]*)(?:pag(?:ina)?\.?\s*)?\d{1,4}(?:\s*(?:\/|di|of)\s*\d{1,4})?(?:[-–—\s]*)$/i.test(
      trimmed
    )
  ) {
    return 0;
  }

  return trimmed.replace(/\s+/g, '').length;
}

export function computeCanvasBlankMetrics(
  rgbaData: Uint8ClampedArray,
  lumThreshold = 242
): { nonWhiteRatio: number; whitePercent: number } {
  const totalPixels = Math.floor(rgbaData.length / 4);
  if (totalPixels === 0) {
    return { nonWhiteRatio: 0, whitePercent: 100 };
  }

  let nonWhite = 0;
  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    const lum =
      0.299 * rgbaData[i] + 0.587 * rgbaData[i + 1] + 0.114 * rgbaData[i + 2];
    if (lum < lumThreshold) {
      nonWhite++;
    }
  }

  const nonWhiteRatio = nonWhite / totalPixels;
  const whitePercent = Number(((1 - nonWhiteRatio) * 100).toFixed(1));
  return { nonWhiteRatio, whitePercent };
}

export function classifyBlankPage(
  charCount: number,
  whitePercent: number,
  sensitivity: BlankSensitivity
): { isBlank: boolean; reason: string } {
  const meta = getBlankSensitivityMeta(sensitivity);
  const formattedWhite = whitePercent.toFixed(1).replace('.', ',');
  const textOk = charCount <= meta.maxChars;
  const visualOk = whitePercent >= meta.minWhitePercent;

  if (textOk && visualOk) {
    const textLabel = charCount === 0 ? 'Nessun testo' : `${charCount} car. minimi`;
    return {
      isBlank: true,
      reason: `${textLabel} · ${formattedWhite}% bianca`,
    };
  }

  return {
    isBlank: false,
    reason:
      charCount > meta.maxChars
        ? `Contiene testo (${charCount} car.)`
        : `Contenuto visivo rilevato (${formattedWhite}% bianca)`,
  };
}

/**
 * Removes selected 0-based page indices from the PDF while guaranteeing at least 1 valid page remains.
 */
export async function removeBlankPagesFromPdf(
  bytes: Uint8Array,
  indicesToRemove: number[]
): Promise<{ outputBytes: Uint8Array; removedCount: number; keptCount: number }> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = doc.getPageCount();
  const removeSet = new Set(indicesToRemove.filter((i) => i >= 0 && i < total));

  if (removeSet.size === 0) {
    return { outputBytes: bytes, removedCount: 0, keptCount: total };
  }
  if (removeSet.size >= total) {
    throw new Error(
      'Impossibile rimuovere tutte le pagine: il documento deve mantenere almeno 1 pagina.'
    );
  }

  const keptIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!removeSet.has(i)) keptIndices.push(i);
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(doc, keptIndices);
  for (const page of copied) {
    out.addPage(page);
  }

  const outputBytes = await out.save({ useObjectStreams: true });
  return {
    outputBytes,
    removedCount: removeSet.size,
    keptCount: keptIndices.length,
  };
}

/**
 * Browser-only combined 2-level analyzer (text content + low-res canvas scan).
 */
export async function analyzePdfBlankPages(
  bytes: Uint8Array,
  sensitivity: BlankSensitivity,
  onProgress?: (current: number, total: number) => void
): Promise<AnalyzedPageInfo[]> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const meta = getBlankSensitivityMeta(sensitivity);
  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  try {
    const total = pdfDoc.numPages;
    const results: AnalyzedPageInfo[] = [];

    for (let i = 1; i <= total; i++) {
      onProgress?.(i, total);
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const rawText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      const charCount = countMeaningfulTextChars(rawText, meta.ignorePageNumbers);

      const viewport = page.getViewport({ scale: 0.3 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      let whitePercent = 100;
      let nonWhiteRatio = 0;
      let thumbnailUrl: string | undefined;

      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const metrics = computeCanvasBlankMetrics(imgData);
        whitePercent = metrics.whitePercent;
        nonWhiteRatio = metrics.nonWhiteRatio;
        thumbnailUrl = canvas.toDataURL('image/png');
      }

      canvas.width = 0;
      canvas.height = 0;

      const classification = classifyBlankPage(charCount, whitePercent, sensitivity);
      results.push({
        pageIndex: i - 1,
        pageNumber: i,
        charCount,
        whitePercent,
        nonWhiteRatio,
        isBlank: classification.isBlank,
        reason: classification.reason,
        thumbnailUrl,
      });
    }

    return results;
  } finally {
    await loadingTask.destroy();
  }
}
