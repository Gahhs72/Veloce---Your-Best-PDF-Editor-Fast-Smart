import type { PlanId } from '../config/premiumCatalog';
import type { UserPlanId } from './authHelpers';

export type TierLevel = 0 | 1 | 2 | 3;

export type UltraLightFeatureId =
  | 'themes'
  | 'signatures_library'
  | 'templates'
  | 'stamps'
  | 'preferences_sync';

export type BrightFeatureId =
  | 'watermark'
  | 'compress_pdf'
  | 'convert_pdf'
  | 'organize_pages'
  | 'batch_pdf';

export type LuminousFeatureId =
  | 'ocr_pdf'
  | 'compare_pdf'
  | 'blank_pages'
  | 'automations';

export type PremiumFeatureId =
  | UltraLightFeatureId
  | BrightFeatureId
  | LuminousFeatureId;

export interface PremiumFeatureMeta<TId extends string = PremiumFeatureId> {
  id: TId;
  title: string;
  description: string;
  minTier: PlanId;
}

export const MAX_PREMIUM_SIGNATURES = 5;
export const MAX_CUSTOM_TEMPLATES = 6;
export const MAX_CUSTOM_STAMPS = 12;
export const MAX_CUSTOM_AUTOMATIONS = 5;

export const ULTRA_LIGHT_FEATURES: Record<
  UltraLightFeatureId,
  PremiumFeatureMeta<UltraLightFeatureId>
> = {
  themes: {
    id: 'themes',
    title: 'Temi esclusivi e colori personalizzati',
    description:
      'Sblocca Notte OLED, Seppia Riposante, Blu Ardesia e la personalizzazione del colore d’accento dell’editor.',
    minTier: 'ultra_light',
  },
  signatures_library: {
    id: 'signatures_library',
    title: 'Libreria di firme riutilizzabili',
    description:
      'Salva fino a 5 firme personali con nome personalizzato nel tuo browser e inseriscile sul PDF con un clic.',
    minTier: 'ultra_light',
  },
  templates: {
    id: 'templates',
    title: 'Modelli PDF personalizzati',
    description:
      'Crea subito documenti pronti all’uso (Fattura, Contratto, Preventivo, Lettera) oppure salva i tuoi modelli locali.',
    minTier: 'ultra_light',
  },
  stamps: {
    id: 'stamps',
    title: 'Timbri personalizzati',
    description:
      'Applica timbri rapidi o crea timbri personalizzati rettangolari e circolari con data odierna opzionale.',
    minTier: 'ultra_light',
  },
  preferences_sync: {
    id: 'preferences_sync',
    title: 'Sincronizzazione delle preferenze',
    description:
      'Salva tema, colore d’accento e timbri personalizzati sul tuo account per ritrovarli su tutti i tuoi dispositivi.',
    minTier: 'ultra_light',
  },
};

export const BRIGHT_FEATURES: Record<BrightFeatureId, PremiumFeatureMeta<BrightFeatureId>> = {
  watermark: {
    id: 'watermark',
    title: 'Filigrana personalizzata',
    description:
      'Applica filigrane testuali (colore, opacità, angolazione, posizione o griglia) o loghi immagine PNG/JPEG direttamente sul PDF.',
    minTier: 'bright',
  },
  compress_pdf: {
    id: 'compress_pdf',
    title: 'Compressione PDF personalizzabile',
    description:
      'Riduci il peso del documento scegliendo tra ottimizzazione Leggera, Bilanciata (144 DPI) o Massima (96 DPI) con anteprima del risparmio.',
    minTier: 'bright',
  },
  convert_pdf: {
    id: 'convert_pdf',
    title: 'Conversioni avanzate PDF',
    description:
      'Esporta pagine PDF come immagini PNG/JPEG (singole o in .zip), unisci più immagini in un unico PDF o estrai il testo in formato .txt.',
    minTier: 'bright',
  },
  organize_pages: {
    id: 'organize_pages',
    title: 'Dividi e numera pagine',
    description:
      'Estrai intervalli specifici (es. 1-3, 5), dividi ogni pagina in file PDF separati in un archivio .zip e aggiungi numeri di pagina personalizzati.',
    minTier: 'bright',
  },
  batch_pdf: {
    id: 'batch_pdf',
    title: 'Elaborazione multipla (Batch)',
    description:
      'Carica più PDF contemporaneamente per applicare in blocco filigrana o compressione e scaricare un unico pacchetto .zip.',
    minTier: 'bright',
  },
};

export const LUMINOUS_FEATURES: Record<
  LuminousFeatureId,
  PremiumFeatureMeta<LuminousFeatureId>
> = {
  ocr_pdf: {
    id: 'ocr_pdf',
    title: 'OCR avanzato (Testo ricercabile)',
    description:
      'Riconosci automaticamente il testo di PDF scansionati in locale (Italiano, Inglese, Francese, Spagnolo, Tedesco) ed esporta un PDF ricercabile.',
    minTier: 'luminous',
  },
  compare_pdf: {
    id: 'compare_pdf',
    title: 'Confronto tra due PDF',
    description:
      'Ispeziona le differenze tra due versioni in modalità Affiancato, Differenze visive pixel-per-pixel e Differenze di testo con report .txt.',
    minTier: 'luminous',
  },
  blank_pages: {
    id: 'blank_pages',
    title: 'Rileva e rimuovi pagine vuote',
    description:
      'Analizza automaticamente testo e pixel di ogni pagina con sensibilità configurabile e rimuovi le pagine vuote in un clic con supporto Undo.',
    minTier: 'luminous',
  },
  automations: {
    id: 'automations',
    title: 'Automazioni e flusso multi-documento',
    description:
      'Concatena rimozione pagine vuote, filigrana, timbri, numerazione e compressione in flussi riutilizzabili su PDF singolo o multi-documento.',
    minTier: 'luminous',
  },
};

export const PREMIUM_FEATURES: Record<PremiumFeatureId, PremiumFeatureMeta> = {
  ...ULTRA_LIGHT_FEATURES,
  ...BRIGHT_FEATURES,
  ...LUMINOUS_FEATURES,
};

export function getPremiumFeatureMeta(featureId: PremiumFeatureId): PremiumFeatureMeta {
  return PREMIUM_FEATURES[featureId];
}

export function getTierLevel(plan: UserPlanId | null | undefined): TierLevel {
  switch (plan) {
    case 'ultra_light':
      return 1;
    case 'bright':
      return 2;
    case 'luminous':
      return 3;
    default:
      return 0;
  }
}

export function hasTierAccess(
  plan: UserPlanId | null | undefined,
  minTier: UserPlanId
): boolean {
  return getTierLevel(plan) >= getTierLevel(minTier);
}

export function getTierLabel(tier: UserPlanId): string {
  switch (tier) {
    case 'ultra_light':
      return 'Ultra Light';
    case 'bright':
      return 'Bright';
    case 'luminous':
      return 'Luminous';
    default:
      return 'Gratuito';
  }
}
