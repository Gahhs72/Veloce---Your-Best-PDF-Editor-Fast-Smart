import JSZip from 'jszip';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { hexToRgb01 } from './pdfEngine';
import {
  buildZipEntryName,
  clampNumber,
  formatPageNumberTemplate,
  sanitizeWinAnsiText,
  type PageNumberConfig,
  type WatermarkImageConfig,
  type WatermarkPosition,
  type WatermarkTextConfig,
} from './brightPdfHelpers';

function computeRotatedDrawOrigin(
  cx: number,
  cy: number,
  width: number,
  height: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = -width / 2;
  const dy = -height / 2;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

function getWatermarkCenters(
  pageWidth: number,
  pageHeight: number,
  position: WatermarkPosition,
  marginY = 44
): Array<{ cx: number; cy: number }> {
  switch (position) {
    case 'header':
      return [{ cx: pageWidth / 2, cy: pageHeight - marginY }];
    case 'footer':
      return [{ cx: pageWidth / 2, cy: marginY }];
    case 'grid': {
      const cols = 3;
      const rows = 4;
      const pts: Array<{ cx: number; cy: number }> = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          pts.push({
            cx: (pageWidth / cols) * (c + 0.5),
            cy: (pageHeight / rows) * (r + 0.5),
          });
        }
      }
      return pts;
    }
    default:
      return [{ cx: pageWidth / 2, cy: pageHeight / 2 }];
  }
}

export async function applyTextWatermarkToPdf(
  bytes: Uint8Array,
  config: WatermarkTextConfig
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const safeText = sanitizeWinAnsiText(config.text.trim()) || 'RISERVATO';
  const { r, g, b } = hexToRgb01(config.color);
  const opacity = clampNumber(config.opacity, 0.05, 1);
  const angle = config.angle;

  for (const page of doc.getPages()) {
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const baseSize = clampNumber(config.fontSize, 8, 160);
    const fontSize =
      config.position === 'grid'
        ? Math.max(12, Math.round(baseSize * 0.48))
        : baseSize;
    const textWidth = font.widthOfTextAtSize(safeText, fontSize);
    const textHeight = font.heightAtSize(fontSize, { descender: false });
    const centers = getWatermarkCenters(pageWidth, pageHeight, config.position);

    for (const pt of centers) {
      const origin = computeRotatedDrawOrigin(
        pt.cx,
        pt.cy,
        textWidth,
        textHeight,
        angle
      );
      page.drawText(safeText, {
        x: origin.x,
        y: origin.y,
        size: fontSize,
        font,
        color: rgb(r, g, b),
        opacity,
        rotate: degrees(angle),
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

export async function applyImageWatermarkToPdf(
  bytes: Uint8Array,
  config: WatermarkImageConfig
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const embedded =
    config.mimeType === 'image/jpeg'
      ? await doc.embedJpg(config.imageBytes)
      : await doc.embedPng(config.imageBytes);

  const opacity = clampNumber(config.opacity, 0.05, 1);
  const scaleFactor = clampNumber(config.scale, 0.08, 0.9);
  const angle = config.angle ?? 0;
  const aspect = embedded.width / Math.max(1, embedded.height);

  for (const page of doc.getPages()) {
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const drawWidth =
      config.position === 'grid'
        ? pageWidth * Math.min(0.24, scaleFactor * 0.55)
        : pageWidth * scaleFactor;
    const drawHeight = drawWidth / Math.max(0.1, aspect);
    const centers = getWatermarkCenters(
      pageWidth,
      pageHeight,
      config.position,
      Math.max(40, drawHeight * 0.65)
    );

    for (const pt of centers) {
      const origin = computeRotatedDrawOrigin(
        pt.cx,
        pt.cy,
        drawWidth,
        drawHeight,
        angle
      );
      page.drawImage(embedded, {
        x: origin.x,
        y: origin.y,
        width: drawWidth,
        height: drawHeight,
        opacity,
        rotate: degrees(angle),
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

export async function compressPdfLight(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setProducer('PDF Editor Veloce');
  doc.setCreator('PDF Editor Veloce');
  const saved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return saved.byteLength < bytes.byteLength ? saved : bytes;
}

export async function extractPdfPages(
  bytes: Uint8Array,
  pageIndices: number[]
): Promise<Uint8Array> {
  if (pageIndices.length === 0) {
    throw new Error('Nessuna pagina selezionata per l’estrazione.');
  }
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = source.getPageCount();
  const safeIndices = pageIndices.filter((i) => i >= 0 && i < total);
  if (safeIndices.length === 0) {
    throw new Error('Intervallo di pagine non valido.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(source, safeIndices);
  for (const p of copied) {
    out.addPage(p);
  }
  return out.save({ useObjectStreams: true });
}

export async function splitPdfToZip(
  bytes: Uint8Array,
  baseName: string
): Promise<{ zipBytes: Uint8Array; pageCount: number }> {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = source.getPageCount();
  const zip = new JSZip();
  const digits = Math.max(2, String(total).length);

  for (let i = 0; i < total; i++) {
    const single = await PDFDocument.create();
    const [copied] = await single.copyPages(source, [i]);
    single.addPage(copied);
    const singleBytes = await single.save({ useObjectStreams: true });
    const suffix = `pagina_${String(i + 1).padStart(digits, '0')}`;
    zip.file(buildZipEntryName(baseName, suffix, 'pdf'), singleBytes);
  }

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  return { zipBytes, pageCount: total };
}

export async function addPageNumbersToPdf(
  bytes: Uint8Array,
  config: PageNumberConfig
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const { r, g, b } = hexToRgb01(config.color);
  const fontSize = clampNumber(config.fontSize, 7, 32);
  const margin = clampNumber(config.marginPt ?? 26, 12, 96);
  const startNum = Math.max(1, Math.round(config.startNumber ?? 1));
  const pages = doc.getPages();
  const total = pages.length;

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();
    const rawLabel = formatPageNumberTemplate(
      config.template,
      startNum + idx,
      startNum + total - 1
    );
    const label = sanitizeWinAnsiText(rawLabel) || `${startNum + idx}`;
    const textWidth = font.widthOfTextAtSize(label, fontSize);

    let x = (width - textWidth) / 2;
    if (config.horizontal === 'left') x = margin;
    else if (config.horizontal === 'right') x = Math.max(margin, width - margin - textWidth);

    const y = config.vertical === 'top' ? height - margin - fontSize * 0.4 : margin;

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(r, g, b),
    });
  });

  return doc.save({ useObjectStreams: true });
}

export interface PdfImageInput {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  name?: string;
}

export async function imagesToPdf(images: PdfImageInput[]): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('Seleziona almeno un’immagine da convertire in PDF.');
  }
  const doc = await PDFDocument.create();
  const a4W = 595.28;
  const a4H = 841.89;
  const margin = 24;

  for (const img of images) {
    const embedded =
      img.mimeType === 'image/jpeg'
        ? await doc.embedJpg(img.bytes)
        : await doc.embedPng(img.bytes);
    const isLandscape = embedded.width > embedded.height;
    const pageW = isLandscape ? a4H : a4W;
    const pageH = isLandscape ? a4W : a4H;
    const page = doc.addPage([pageW, pageH]);

    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const scale = Math.min(availW / embedded.width, availH / embedded.height, 1.5);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return doc.save({ useObjectStreams: true });
}
