import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import {
  buildZipEntryName,
  getCompressionProfileMeta,
  type CompressionProfile,
  type ExportImageDpi,
  type ExportImageFormat,
} from './brightPdfHelpers';
import { compressPdfLight, type PdfImageInput } from './brightPdfOps';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function compressPdfWithProfile(
  bytes: Uint8Array,
  profile: CompressionProfile,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  if (profile === 'light') {
    onProgress?.(1, 1);
    return compressPdfLight(bytes);
  }

  const meta = getCompressionProfileMeta(profile);
  const dpi = meta.dpi ?? 144;
  const quality = meta.jpegQuality ?? 0.72;
  const scale = dpi / 72;

  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const srcDoc = await loadingTask.promise;

  try {
    const outDoc = await PDFDocument.create();
    const total = srcDoc.numPages;

    for (let i = 1; i <= total; i++) {
      onProgress?.(i, total);
      const page = await srcDoc.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport: renderViewport,
        canvas,
      }).promise;

      const jpegUrl = canvas.toDataURL('image/jpeg', quality);
      const jpegBytes = dataUrlToBytes(jpegUrl);
      const embedded = await outDoc.embedJpg(jpegBytes);
      const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseViewport.width,
        height: baseViewport.height,
      });

      canvas.width = 0;
      canvas.height = 0;
    }

    const compressed = await outDoc.save({ useObjectStreams: true });
    // Keep original if rasterization actually inflated a tiny vector PDF
    return compressed.byteLength < bytes.byteLength ? compressed : bytes;
  } finally {
    await loadingTask.destroy();
  }
}

export interface RenderedPdfImage {
  pageNumber: number;
  filename: string;
  mimeType: 'image/png' | 'image/jpeg';
  bytes: Uint8Array;
  dataUrl: string;
}

export async function pdfToImages(
  bytes: Uint8Array,
  baseName: string,
  format: ExportImageFormat,
  dpi: ExportImageDpi,
  onProgress?: (current: number, total: number) => void
): Promise<RenderedPdfImage[]> {
  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;
  const scale = dpi / 72;
  const mimeType: 'image/png' | 'image/jpeg' =
    format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';

  try {
    const results: RenderedPdfImage[] = [];
    const total = pdfDoc.numPages;
    const digits = Math.max(2, String(total).length);

    for (let i = 1; i <= total; i++) {
      onProgress?.(i, total);
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport,
        canvas,
      }).promise;

      const dataUrl = canvas.toDataURL(mimeType, format === 'jpeg' ? 0.9 : undefined);
      results.push({
        pageNumber: i,
        filename: buildZipEntryName(baseName, `pagina_${String(i).padStart(digits, '0')}`, ext),
        mimeType,
        bytes: dataUrlToBytes(dataUrl),
        dataUrl,
      });

      canvas.width = 0;
      canvas.height = 0;
    }

    return results;
  } finally {
    await loadingTask.destroy();
  }
}

export async function packageImagesToZip(images: RenderedPdfImage[]): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const img of images) {
    zip.file(img.filename, img.bytes);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

export async function extractTextFromPdf(
  bytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<{ text: string; pageCount: number; charCount: number }> {
  const copy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdfDoc = await loadingTask.promise;

  try {
    const sections: string[] = [];
    const total = pdfDoc.numPages;

    for (let i = 1; i <= total; i++) {
      onProgress?.(i, total);
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const text = item.str;
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trimEnd());
          currentLine = text;
        } else {
          if (currentLine && text && !currentLine.endsWith(' ') && !text.startsWith(' ')) {
            currentLine += ' ';
          }
          currentLine += text;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trimEnd());

      sections.push(`=== Pagina ${i} di ${total} ===\n${lines.join('\n')}`);
    }

    const finalText = sections.join('\n\n').trim();
    return {
      text: finalText,
      pageCount: total,
      charCount: finalText.length,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function readImageFileForPdf(file: File): Promise<PdfImageInput> {
  const mime = file.type;
  if (mime === 'image/png' || mime === 'image/jpeg') {
    const buf = await file.arrayBuffer();
    return {
      bytes: new Uint8Array(buf),
      mimeType: mime,
      name: file.name,
    };
  }

  // Convert WebP or other browser-supported formats to PNG via canvas
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Impossibile leggere ${file.name}`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas non disponibile.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const pngUrl = canvas.toDataURL('image/png');
    return {
      bytes: dataUrlToBytes(pngUrl),
      mimeType: 'image/png',
      name: file.name,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function downloadTextFile(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
