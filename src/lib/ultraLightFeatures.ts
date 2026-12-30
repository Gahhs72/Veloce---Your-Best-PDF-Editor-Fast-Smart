export type EditorThemeId = 'light' | 'dark' | 'oled' | 'sepia' | 'slate';
export type StampShape = 'rect' | 'circle';
export type BuiltInTemplateKind = 'invoice' | 'contract' | 'quote' | 'letter';

export interface EditorThemeMeta {
  id: EditorThemeId;
  label: string;
  description: string;
  isDarkSurface: boolean;
  premium: boolean;
  previewBg: string;
  previewAccent: string;
  previewBorder: string;
}

export const EDITOR_THEMES: readonly EditorThemeMeta[] = [
  {
    id: 'light',
    label: 'Chiaro',
    description: 'Tema standard luminoso e pulito.',
    isDarkSurface: false,
    premium: false,
    previewBg: '#EDF0F4',
    previewAccent: '#0066E0',
    previewBorder: '#CBD5E1',
  },
  {
    id: 'dark',
    label: 'Scuro',
    description: 'Tema standard scuro bilanciato.',
    isDarkSurface: true,
    premium: false,
    previewBg: '#12171F',
    previewAccent: '#3B82F6',
    previewBorder: '#334155',
  },
  {
    id: 'oled',
    label: 'Notte OLED',
    description: 'Nero puro ad alto contrasto per schermi OLED.',
    isDarkSurface: true,
    premium: true,
    previewBg: '#000000',
    previewAccent: '#38BDF8',
    previewBorder: '#262626',
  },
  {
    id: 'sepia',
    label: 'Seppia Riposante',
    description: 'Tonalità calde per lettura prolungata senza affaticare.',
    isDarkSurface: false,
    premium: true,
    previewBg: '#F4ECDA',
    previewAccent: '#B45309',
    previewBorder: '#D4C3A3',
  },
  {
    id: 'slate',
    label: 'Blu Ardesia',
    description: 'Ambiente professionale profondo blu-ardesia.',
    isDarkSurface: true,
    premium: true,
    previewBg: '#101A2B',
    previewAccent: '#60A5FA',
    previewBorder: '#2A3C58',
  },
];

export function getThemeMeta(themeId: EditorThemeId): EditorThemeMeta {
  return EDITOR_THEMES.find((t) => t.id === themeId) ?? EDITOR_THEMES[0];
}

export function isThemeDark(themeId: EditorThemeId): boolean {
  return getThemeMeta(themeId).isDarkSurface;
}

export interface AccentPreset {
  hex: string;
  label: string;
}

export const DEFAULT_ACCENT_HEX = '#0066E0';

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { hex: '#0066E0', label: 'Blu Veloce' },
  { hex: '#0EA5E9', label: 'Azzurro Cielo' },
  { hex: '#0D9488', label: 'Verde Ottanio' },
  { hex: '#7C3AED', label: 'Viola Studio' },
  { hex: '#E11D48', label: 'Carminio' },
  { hex: '#D97706', label: 'Ambra' },
];

export function sanitizeHexColor(raw: unknown, fallback = DEFAULT_ACCENT_HEX): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const safe = sanitizeHexColor(hex);
  const num = parseInt(safe.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function hexToHoverHex(hex: string, factor = 0.84): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const dr = Math.max(0, Math.min(255, Math.round(r * factor)));
  const dg = Math.max(0, Math.min(255, Math.round(g * factor)));
  const db = Math.max(0, Math.min(255, Math.round(b * factor)));
  return `#${dr.toString(16).padStart(2, '0')}${dg.toString(16).padStart(2, '0')}${db.toString(16).padStart(2, '0')}`.toUpperCase();
}

export interface CustomStampConfig {
  id: string;
  text: string;
  color: string;
  shape: StampShape;
  includeDate: boolean;
  createdAtMs: number;
}

export const QUICK_STAMP_PRESETS: readonly Omit<CustomStampConfig, 'createdAtMs'>[] = [
  {
    id: 'preset-approvato',
    text: 'APPROVATO',
    color: '#059669',
    shape: 'rect',
    includeDate: true,
  },
  {
    id: 'preset-riservato',
    text: 'RISERVATO',
    color: '#DC2626',
    shape: 'rect',
    includeDate: false,
  },
  {
    id: 'preset-pagato',
    text: 'PAGATO',
    color: '#0066E0',
    shape: 'circle',
    includeDate: true,
  },
  {
    id: 'preset-copia-conforme',
    text: 'COPIA CONFORME',
    color: '#475569',
    shape: 'rect',
    includeDate: true,
  },
  {
    id: 'preset-urgente',
    text: 'URGENTE',
    color: '#D97706',
    shape: 'rect',
    includeDate: false,
  },
];

export function formatStampDateIt(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

export interface BuiltInTemplateMeta {
  id: BuiltInTemplateKind;
  name: string;
  description: string;
  category: string;
}

export const BUILT_IN_TEMPLATES: readonly BuiltInTemplateMeta[] = [
  {
    id: 'invoice',
    name: 'Fattura / Ricevuta',
    description: 'Intestazione mittente e cliente, tabella voci, imponibile, IVA e totale.',
    category: 'Amministrazione',
  },
  {
    id: 'contract',
    name: 'Contratto / Accordo base',
    description: 'Struttura formale con parti contraenti, oggetto, durata e spazi firma.',
    category: 'Legale',
  },
  {
    id: 'quote',
    name: 'Preventivo professionale',
    description: 'Proposta commerciale ordinata con descrizione servizi, costi e validità.',
    category: 'Commerciale',
  },
  {
    id: 'letter',
    name: 'Lettera formale',
    description: 'Layout pulito con mittente, destinatario, data, oggetto e chiusura.',
    category: 'Corrispondenza',
  },
];

export interface SavedCustomTemplate {
  id: string;
  name: string;
  createdAtMs: number;
  pdfBase64?: string;
  annotationsJson?: string;
}

export type SavedAutomationActionKind =
  | 'remove_blank_pages'
  | 'watermark'
  | 'stamp'
  | 'page_numbers'
  | 'compress';

export interface SavedAutomationStep {
  id: string;
  type: SavedAutomationActionKind;
  enabled: boolean;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkAngle?: -45 | 0 | 45;
  stampText?: string;
  stampColor?: string;
  stampPosition?: 'top_right' | 'top_left' | 'bottom_right' | 'center';
  pageNumberTemplate?: string;
  compressionProfile?: 'light' | 'balanced' | 'max';
}

export interface SavedAutomationWorkflow {
  id: string;
  name: string;
  steps: SavedAutomationStep[];
  createdAtMs: number;
}

export interface EditorPreferences {
  theme: EditorThemeId;
  accentColor: string;
  customStamps: CustomStampConfig[];
  customAutomations?: SavedAutomationWorkflow[];
  defaultFontSize: number;
  defaultConstrainToPage: boolean;
  defaultSnapEnabled: boolean;
  updatedAt: number;
}

export const DEFAULT_EDITOR_PREFERENCES: EditorPreferences = {
  theme: 'light',
  accentColor: DEFAULT_ACCENT_HEX,
  customStamps: [],
  customAutomations: [],
  defaultFontSize: 16,
  defaultConstrainToPage: true,
  defaultSnapEnabled: true,
  updatedAt: 0,
};

const VALID_THEMES = new Set<EditorThemeId>(['light', 'dark', 'oled', 'sepia', 'slate']);
const VALID_AUTOMATION_TYPES = new Set<SavedAutomationActionKind>([
  'remove_blank_pages',
  'watermark',
  'stamp',
  'page_numbers',
  'compress',
]);

export function normalizeEditorPreferences(raw: unknown): EditorPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_EDITOR_PREFERENCES, customStamps: [], customAutomations: [] };
  }
  const rec = raw as Record<string, unknown>;
  const rawTheme = typeof rec.theme === 'string' ? rec.theme : 'light';
  const theme: EditorThemeId = VALID_THEMES.has(rawTheme as EditorThemeId)
    ? (rawTheme as EditorThemeId)
    : 'light';

  const accentColor = sanitizeHexColor(rec.accentColor, DEFAULT_ACCENT_HEX);

  const customStamps: CustomStampConfig[] = [];
  if (Array.isArray(rec.customStamps)) {
    for (const item of rec.customStamps.slice(0, 12)) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Record<string, unknown>;
      const text = typeof s.text === 'string' ? s.text.trim().slice(0, 28) : '';
      if (!text) continue;
      customStamps.push({
        id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `stamp-${Date.now()}-${customStamps.length}`,
        text: text.toUpperCase(),
        color: sanitizeHexColor(s.color, '#DC2626'),
        shape: s.shape === 'circle' ? 'circle' : 'rect',
        includeDate: Boolean(s.includeDate),
        createdAtMs: typeof s.createdAtMs === 'number' && Number.isFinite(s.createdAtMs) ? s.createdAtMs : 0,
      });
    }
  }

  const customAutomations: SavedAutomationWorkflow[] = [];
  if (Array.isArray(rec.customAutomations)) {
    for (const item of rec.customAutomations.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      const wf = item as Record<string, unknown>;
      const name = typeof wf.name === 'string' ? wf.name.trim().slice(0, 40) : '';
      if (!name || !Array.isArray(wf.steps)) continue;
      const steps: SavedAutomationStep[] = [];
      for (const rawStep of wf.steps.slice(0, 8)) {
        if (!rawStep || typeof rawStep !== 'object') continue;
        const st = rawStep as Record<string, unknown>;
        if (typeof st.type !== 'string' || !VALID_AUTOMATION_TYPES.has(st.type as SavedAutomationActionKind)) {
          continue;
        }
        steps.push({
          id: typeof st.id === 'string' && st.id.trim() ? st.id.trim() : `st-${steps.length}`,
          type: st.type as SavedAutomationActionKind,
          enabled: typeof st.enabled === 'boolean' ? st.enabled : true,
          watermarkText: typeof st.watermarkText === 'string' ? st.watermarkText.slice(0, 40) : undefined,
          watermarkOpacity: typeof st.watermarkOpacity === 'number' ? st.watermarkOpacity : undefined,
          watermarkAngle:
            st.watermarkAngle === 0 || st.watermarkAngle === 45 || st.watermarkAngle === -45
              ? st.watermarkAngle
              : undefined,
          stampText: typeof st.stampText === 'string' ? st.stampText.slice(0, 28) : undefined,
          stampColor: typeof st.stampColor === 'string' ? sanitizeHexColor(st.stampColor, '#059669') : undefined,
          stampPosition:
            st.stampPosition === 'top_left' ||
            st.stampPosition === 'top_right' ||
            st.stampPosition === 'bottom_right' ||
            st.stampPosition === 'center'
              ? st.stampPosition
              : undefined,
          pageNumberTemplate:
            typeof st.pageNumberTemplate === 'string' ? st.pageNumberTemplate.slice(0, 40) : undefined,
          compressionProfile:
            st.compressionProfile === 'light' ||
            st.compressionProfile === 'balanced' ||
            st.compressionProfile === 'max'
              ? st.compressionProfile
              : undefined,
        });
      }
      if (steps.length > 0) {
        customAutomations.push({
          id: typeof wf.id === 'string' && wf.id.trim() ? wf.id.trim() : `wf-${customAutomations.length}`,
          name,
          steps,
          createdAtMs: typeof wf.createdAtMs === 'number' && Number.isFinite(wf.createdAtMs) ? wf.createdAtMs : 0,
        });
      }
    }
  }

  const rawFontSize = Number(rec.defaultFontSize);
  const defaultFontSize =
    Number.isFinite(rawFontSize) && rawFontSize >= 8 && rawFontSize <= 72
      ? Math.round(rawFontSize)
      : 16;

  const updatedAt =
    typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0;

  return {
    theme,
    accentColor,
    customStamps,
    customAutomations,
    defaultFontSize,
    defaultConstrainToPage:
      typeof rec.defaultConstrainToPage === 'boolean' ? rec.defaultConstrainToPage : true,
    defaultSnapEnabled:
      typeof rec.defaultSnapEnabled === 'boolean' ? rec.defaultSnapEnabled : true,
    updatedAt,
  };
}

export function mergeEditorPreferences(
  localPrefs: EditorPreferences,
  remotePrefs: EditorPreferences | null | undefined
): EditorPreferences {
  if (!remotePrefs) return localPrefs;
  if (remotePrefs.updatedAt > localPrefs.updatedAt) {
    return remotePrefs;
  }
  return localPrefs;
}

/**
 * Browser-only renderer that converts a stamp configuration into a crisp transparent PNG data URL
 * compatible with drag/resize/rotate and pdf-lib export.
 */
export function renderStampToPngDataUrl(
  config: Pick<CustomStampConfig, 'text' | 'color' | 'shape' | 'includeDate'>,
  dateOverride?: Date
): { dataUrl: string; aspectRatio: number } {
  const safeText = (config.text.trim() || 'TIMBRO').toUpperCase().slice(0, 28);
  const safeColor = sanitizeHexColor(config.color, '#DC2626');
  const dateLabel = config.includeDate ? formatStampDateIt(dateOverride) : '';

  const canvas = document.createElement('canvas');
  if (config.shape === 'circle') {
    const size = 420;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.strokeStyle = safeColor;
      ctx.fillStyle = safeColor;
      ctx.globalAlpha = 0.92;

      const cx = size / 2;
      const cy = size / 2;

      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 186, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 162, 0, Math.PI * 2);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontSize = safeText.length > 14 ? 32 : safeText.length > 9 ? 40 : 48;
      ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;
      ctx.fillText(safeText, cx, dateLabel ? cy - 22 : cy, 290);

      if (dateLabel) {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 108, cy + 18);
        ctx.lineTo(cx + 108, cy + 18);
        ctx.stroke();

        ctx.font = '700 28px ui-monospace, Menlo, monospace';
        ctx.fillText(dateLabel, cx, cy + 54, 240);
      }
    }
    return { dataUrl: canvas.toDataURL('image/png'), aspectRatio: 1 };
  }

  const width = 560;
  const height = dateLabel ? 210 : 165;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = safeColor;
    ctx.fillStyle = safeColor;
    ctx.globalAlpha = 0.92;

    const r = 20;
    const drawRoundRect = (x: number, y: number, w: number, h: number, rad: number) => {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    };

    ctx.lineWidth = 12;
    drawRoundRect(16, 16, width - 32, height - 32, r);
    ctx.stroke();

    ctx.lineWidth = 3.5;
    drawRoundRect(32, 32, width - 64, height - 64, Math.max(8, r - 8));
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = safeText.length > 16 ? 40 : safeText.length > 11 ? 48 : 56;
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;
    ctx.fillText(safeText, width / 2, dateLabel ? height / 2 - 22 : height / 2 + 2, width - 104);

    if (dateLabel) {
      ctx.font = '700 28px ui-monospace, Menlo, monospace';
      ctx.fillText(dateLabel, width / 2, height / 2 + 34, width - 120);
    }
  }

  return { dataUrl: canvas.toDataURL('image/png'), aspectRatio: width / height };
}
