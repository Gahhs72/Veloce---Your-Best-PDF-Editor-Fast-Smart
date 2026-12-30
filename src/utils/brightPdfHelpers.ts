export type WatermarkPosition = 'center' | 'header' | 'footer' | 'grid';
export type WatermarkAngle = -45 | 0 | 45;
export type CompressionProfile = 'light' | 'balanced' | 'max';
export type ExportImageFormat = 'png' | 'jpeg';
export type ExportImageDpi = 150 | 300;
export type PageNumberVertical = 'top' | 'bottom';
export type PageNumberHorizontal = 'left' | 'center' | 'right';

export interface WatermarkTextConfig {
  text: string;
  color: string;
  fontSize: number;
  opacity: number;
  angle: WatermarkAngle;
  position: WatermarkPosition;
}

export interface WatermarkImageConfig {
  imageBytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  opacity: number;
  scale: number; // 0.1 to 0.9 of page width
  position: WatermarkPosition;
  angle?: WatermarkAngle;
}

export interface PageNumberConfig {
  template: string; // supports {n} and {total}
  vertical: PageNumberVertical;
  horizontal: PageNumberHorizontal;
  fontSize: number;
  color: string;
  marginPt?: number;
  startNumber?: number;
}

export interface CompressionProfileMeta {
  id: CompressionProfile;
  label: string;
  shortDesc: string;
  dpi: number | null;
  jpegQuality: number | null;
  typicalFactor: number;
}

export const WATERMARK_ANGLES: readonly WatermarkAngle[] = [-45, 0, 45];

export const COMPRESSION_PROFILES: readonly CompressionProfileMeta[] = [
  {
    id: 'light',
    label: 'Leggera',
    shortDesc: 'Ottimizza struttura e metadati · zero perdita visiva',
    dpi: null,
    jpegQuality: null,
    typicalFactor: 0.9,
  },
  {
    id: 'balanced',
    label: 'Bilanciata',
    shortDesc: 'Ricompressione nitida a 144 DPI · uso quotidiano',
    dpi: 144,
    jpegQuality: 0.72,
    typicalFactor: 0.52,
  },
  {
    id: 'max',
    label: 'Massima',
    shortDesc: 'Riduzione spinta a 96 DPI · invio email veloce',
    dpi: 96,
    jpegQuality: 0.48,
    typicalFactor: 0.28,
  },
];

export function getCompressionProfileMeta(profile: CompressionProfile): CompressionProfileMeta {
  return COMPRESSION_PROFILES.find((p) => p.id === profile) ?? COMPRESSION_PROFILES[0];
}

export function formatBytesIt(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1).replace('.', ',') : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1).replace('.', ',')} MB`;
}

export function estimateCompressedBytes(
  originalBytes: number,
  profile: CompressionProfile
): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  const meta = getCompressionProfileMeta(profile);
  // Very small PDFs rarely shrink below header overhead
  if (originalBytes < 12 * 1024) {
    return Math.max(Math.round(originalBytes * 0.92), Math.min(originalBytes, 1024));
  }
  return Math.max(1024, Math.round(originalBytes * meta.typicalFactor));
}

export function computeCompressionSavingPercent(
  originalBytes: number,
  compressedBytes: number
): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  const pct = ((originalBytes - compressedBytes) / originalBytes) * 100;
  return Math.max(-99, Math.min(99, Math.round(pct)));
}

export function parsePageRange(
  input: string,
  totalPages: number
): { indices: number[]; error?: string } {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    return { indices: [], error: 'Il documento non contiene pagine valide.' };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { indices: [], error: 'Inserisci almeno una pagina o un intervallo (es. 1-3, 5).' };
  }

  const tokens = trimmed
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { indices: [], error: 'Inserisci almeno una pagina o un intervallo (es. 1-3, 5).' };
  }

  const seen = new Set<number>();
  const indices: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const pageNum = parseInt(token, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        return {
          indices: [],
          error: `La pagina ${pageNum} non esiste (totale pagine: ${totalPages}).`,
        };
      }
      const idx = pageNum - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
      continue;
    }

    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          indices: [],
          error: `Intervallo "${token}" fuori dai limiti (1–${totalPages}).`,
        };
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        const idx = p - 1;
        if (!seen.has(idx)) {
          seen.add(idx);
          indices.push(idx);
        }
      }
      continue;
    }

    return {
      indices: [],
      error: `Formato non valido: "${token}". Usa numeri o intervalli come 1-3, 5.`,
    };
  }

  return { indices };
}

export function formatPageNumberTemplate(
  template: string,
  pageNumber: number,
  totalPages: number
): string {
  const safeTemplate = template.trim() || 'Pagina {n} di {total}';
  return safeTemplate
    .replace(/\{n\}/gi, String(pageNumber))
    .replace(/\{total(?:e)?\}/gi, String(totalPages));
}

export function sanitizeWinAnsiText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export function stripFileExtension(filename: string): string {
  const clean = filename.trim() || 'documento';
  return clean.replace(/\.(pdf|png|jpe?g|webp|txt|zip)$/i, '') || 'documento';
}

export function buildZipEntryName(base: string, suffix: string, ext: string): string {
  const safeBase = stripFileExtension(base).replace(/[\\/:*?"<>|]+/g, '_');
  const safeSuffix = suffix ? `_${suffix}` : '';
  const safeExt = ext.replace(/^\./, '');
  return `${safeBase}${safeSuffix}.${safeExt}`;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
