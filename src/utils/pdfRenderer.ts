import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfPageMeta } from '../types/pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export async function extractPdfMetadataAndThumbnails(
  bytes: Uint8Array,
  thumbScale = 0.28
): Promise<PdfPageMeta[]> {
  // Always copy buffer because pdf.js transfers/detaches typed arrays to worker
  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  try {
    const pages: PdfPageMeta[] = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const thumbViewport = page.getViewport({ scale: thumbScale });

      let thumbnailUrl: string | undefined;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(thumbViewport.width));
        canvas.height = Math.max(1, Math.floor(thumbViewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({
            canvasContext: ctx,
            viewport: thumbViewport,
            canvas,
          }).promise;
          thumbnailUrl = canvas.toDataURL('image/png');
        }
      } catch {
        thumbnailUrl = undefined;
      }

      pages.push({
        pageIndex: i - 1,
        pageNumber: i,
        widthPt: Math.round(viewport.width),
        heightPt: Math.round(viewport.height),
        rotation: page.rotate || 0,
        thumbnailUrl,
      });
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderPdfPageToCanvas(
  bytes: Uint8Array,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number,
  signal?: AbortSignal
): Promise<{ widthCss: number; heightCss: number }> {
  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  try {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const safeIndex = Math.max(0, Math.min(pageIndex, pdfDoc.numPages - 1));
    const page = await pdfDoc.getPage(safeIndex + 1);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssViewport = page.getViewport({ scale });
    const renderViewport = page.getViewport({ scale: scale * dpr });

    canvas.width = Math.max(1, Math.floor(renderViewport.width));
    canvas.height = Math.max(1, Math.floor(renderViewport.height));
    canvas.style.width = `${Math.round(cssViewport.width)}px`;
    canvas.style.height = `${Math.round(cssViewport.height)}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        widthCss: Math.round(cssViewport.width),
        heightCss: Math.round(cssViewport.height),
      };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const renderTask = page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    });

    const onAbort = () => {
      try {
        renderTask.cancel();
      } catch {
        // ignore cancel error
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      await renderTask.promise;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }

    return {
      widthCss: Math.round(cssViewport.width),
      heightCss: Math.round(cssViewport.height),
    };
  } finally {
    await loadingTask.destroy();
  }
}
