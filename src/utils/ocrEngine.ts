import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  clampNumber,
  parsePageRange,
  sanitizeWinAnsiText,
} from './brightPdfHelpers';

export type OcrLanguageCode = 'ita' | 'eng' | 'fra' | 'spa' | 'deu';
export type OcrPageRangeMode = 'all' | 'current' | 'custom';

export const OCR_LANGUAGES: ReadonlyArray<{
  code: OcrLanguageCode;
  label: string;
}> = [
  { code: 'ita', label: 'Italiano' },
  { code: 'eng', label: 'Inglese' },
  { code: 'fra', label: 'Francese' },
  { code: 'spa', label: 'Spagnolo' },
  { code: 'deu', label: 'Tedesco' },
];

export interface OcrBoxLine {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface OcrPageResult {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  text: string;
  confidence: number;
  imageWidth: number;
  imageHeight: number;
  lines: OcrBoxLine[];
}

export interface OcrProgressUpdate {
  currentPage: number;
  totalSelected: number;
  pageNumber: number;
  percent: number;
  statusLabel: string;
}

export function resolveOcrPageIndices(
  mode: OcrPageRangeMode,
  currentPageIndex: number,
  customRange: string,
  totalPages: number
): { indices: number[]; exceedsLargeWarning: boolean; error?: string } {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    return {
      indices: [],
      exceedsLargeWarning: false,
      error: 'Il documento non contiene pagine valide.',
    };
  }

  let indices: number[] = [];
  if (mode === 'all') {
    indices = Array.from({ length: totalPages }, (_, i) => i);
  } else if (mode === 'current') {
    const safeIdx = clampNumber(currentPageIndex, 0, totalPages - 1);
    indices = [safeIdx];
  } else {
    const parsed = parsePageRange(customRange, totalPages);
    if (parsed.error) {
      return {
        indices: [],
        exceedsLargeWarning: totalPages > 25,
        error: parsed.error,
      };
    }
    indices = parsed.indices;
  }

  return {
    indices,
    exceedsLargeWarning: totalPages > 25 || indices.length > 25,
  };
}

export function formatOcrPlainText(results: readonly OcrPageResult[]): string {
  if (results.length === 0) return '';
  return results
    .map((page) => {
      const body = page.text.trim() || '(Nessun testo rilevato su questa pagina)';
      return `=== Pagina ${page.pageNumber} ===\n${body}`;
    })
    .join('\n\n')
    .trim();
}

export function computePdfTextRectFromOcrBox(
  bbox: { x0: number; y0: number; x1: number; y1: number },
  imageWidth: number,
  imageHeight: number,
  pageWidth: number,
  pageHeight: number
): { x: number; y: number; fontSize: number; targetWidth: number } {
  const safeImgW = Math.max(1, imageWidth);
  const safeImgH = Math.max(1, imageHeight);
  const scaleX = pageWidth / safeImgW;
  const scaleY = pageHeight / safeImgH;

  const boxWidth = Math.max(4, (bbox.x1 - bbox.x0) * scaleX);
  const boxHeight = Math.max(6, (bbox.y1 - bbox.y0) * scaleY);
  const x = clampNumber(bbox.x0 * scaleX, 0, Math.max(0, pageWidth - 4));
  // In PDF bottom-left coordinates, baseline sits near the bottom of the OCR box
  const y = clampNumber(pageHeight - bbox.y1 * scaleY + boxHeight * 0.14, 2, pageHeight - 4);
  const fontSize = clampNumber(boxHeight * 0.82, 5, 48);

  return { x, y, fontSize, targetWidth: boxWidth };
}

/**
 * Embeds an invisible (opacity: 0) searchable text layer onto the scanned PDF pages
 * so recognized text can be searched, highlighted, and copied in any PDF reader.
 */
export async function embedSearchableOcrTextLayer(
  pdfBytes: Uint8Array,
  ocrPages: readonly OcrPageResult[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  for (const ocrPage of ocrPages) {
    const page = pages[ocrPage.pageIndex];
    if (!page) continue;

    const { width: pageWidth, height: pageHeight } = page.getSize();
    const lines =
      ocrPage.lines.length > 0
        ? ocrPage.lines
        : ocrPage.text
            .split(/\r?\n/)
            .map((line, idx, arr) => ({
              text: line.trim(),
              bbox: {
                x0: 40,
                y0: 40 + (idx * (ocrPage.imageHeight - 80)) / Math.max(1, arr.length),
                x1: Math.max(100, ocrPage.imageWidth - 40),
                y1: 60 + (idx * (ocrPage.imageHeight - 80)) / Math.max(1, arr.length),
              },
            }))
            .filter((item) => item.text.length > 0);

    for (const line of lines) {
      const safeLine = sanitizeWinAnsiText(line.text.trim());
      if (!safeLine) continue;

      const placement = computePdfTextRectFromOcrBox(
        line.bbox,
        ocrPage.imageWidth,
        ocrPage.imageHeight,
        pageWidth,
        pageHeight
      );

      let fontSize = placement.fontSize;
      const measured = font.widthOfTextAtSize(safeLine, fontSize);
      if (measured > placement.targetWidth && measured > 0) {
        fontSize = clampNumber(fontSize * (placement.targetWidth / measured), 4, 48);
      }

      page.drawText(safeLine, {
        x: placement.x,
        y: placement.y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

/**
 * Browser-only OCR runner. Dynamically imports `tesseract.js` ONLY when executed
 * so the initial editor bundle remains fast and lightweight.
 */
export async function runPdfOcr(params: {
  bytes: Uint8Array;
  lang: OcrLanguageCode;
  pageIndices: number[];
  onProgress?: (update: OcrProgressUpdate) => void;
  signal?: AbortSignal;
}): Promise<OcrPageResult[]> {
  const { bytes, lang, pageIndices, onProgress, signal } = params;
  if (pageIndices.length === 0) {
    throw new Error('Seleziona almeno una pagina da analizzare con OCR.');
  }
  if (signal?.aborted) {
    throw new DOMException('OCR annullato', 'AbortError');
  }

  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const tesseractMod = await import('tesseract.js');
  const createWorker =
    tesseractMod.createWorker ??
    (
      tesseractMod as unknown as {
        default?: { createWorker?: typeof tesseractMod.createWorker };
      }
    ).default?.createWorker;

  if (!createWorker) {
    throw new Error('Motore OCR non disponibile in questo browser.');
  }

  let activeIndexPos = 0;
  let activePageNumber = pageIndices[0] + 1;
  const totalSelected = pageIndices.length;

  const worker = await createWorker(lang, 1, {
    logger: (msg) => {
      if (signal?.aborted) return;
      const stageProgress = typeof msg.progress === 'number' ? msg.progress : 0;
      const overallPct = Math.min(
        99,
        Math.round(((activeIndexPos + stageProgress) / totalSelected) * 100)
      );
      const statusLabel =
        msg.status === 'recognizing text'
          ? `Pagina ${activeIndexPos + 1} di ${totalSelected} (pag. ${activePageNumber}) — Riconoscimento testo in corso...`
          : `Pagina ${activeIndexPos + 1} di ${totalSelected} — Preparazione motore OCR (${lang.toUpperCase()})...`;
      onProgress?.({
        currentPage: activeIndexPos + 1,
        totalSelected,
        pageNumber: activePageNumber,
        percent: overallPct,
        statusLabel,
      });
    },
  });

  const onAbort = () => {
    void worker.terminate().catch(() => {
      // ignore termination failure on abort
    });
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  const results: OcrPageResult[] = [];

  try {
    for (let i = 0; i < pageIndices.length; i++) {
      if (signal?.aborted) {
        throw new DOMException('OCR annullato', 'AbortError');
      }

      activeIndexPos = i;
      const pageIdx = pageIndices[i];
      const pageNum = pageIdx + 1;
      activePageNumber = pageNum;

      onProgress?.({
        currentPage: i + 1,
        totalSelected,
        pageNumber: pageNum,
        percent: Math.round((i / totalSelected) * 100),
        statusLabel: `Pagina ${i + 1} di ${totalSelected} (pag. ${pageNum}) — Rendering pagina...`,
      });

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Contesto grafico non disponibile per OCR.');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport,
        canvas,
      }).promise;

      if (signal?.aborted) {
        canvas.width = 0;
        canvas.height = 0;
        throw new DOMException('OCR annullato', 'AbortError');
      }

      const rec = await worker.recognize(canvas, {}, { text: true, blocks: true });

      const lines: OcrBoxLine[] = [];
      for (const block of rec.data.blocks ?? []) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            const clean = line.text.trim();
            if (!clean) continue;
            lines.push({
              text: clean,
              bbox: {
                x0: line.bbox.x0,
                y0: line.bbox.y0,
                x1: line.bbox.x1,
                y1: line.bbox.y1,
              },
            });
          }
        }
      }

      results.push({
        pageIndex: pageIdx,
        pageNumber: pageNum,
        text: rec.data.text || '',
        confidence: rec.data.confidence || 0,
        imageWidth: canvas.width,
        imageHeight: canvas.height,
        lines,
      });

      canvas.width = 0;
      canvas.height = 0;
    }

    onProgress?.({
      currentPage: totalSelected,
      totalSelected,
      pageNumber: activePageNumber,
      percent: 100,
      statusLabel: 'OCR completato.',
    });

    return results;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await Promise.allSettled([worker.terminate(), loadingTask.destroy()]);
  }
}
