export type BillingMode = 'monthly' | 'pass_30d' | 'annual';
export type PlanId = 'ultra_light' | 'bright' | 'luminous';
export type ExternalCloudId = 'google_drive' | 'onedrive' | 'dropbox';

export interface PlanBillingOption {
  mode: BillingMode;
  label: string;
  shortLabel: string;
  priceEur: number;
  formattedPrice: string;
  periodSuffix: string;
  isRecurring: boolean;
  billingNotice: string;
  stripePriceId: string;
  checkoutEnabled: boolean;
}

export interface PremiumPlan {
  id: PlanId;
  name: string;
  tierLabel: string;
  tagline: string;
  accentHex: string;
  accentSoftLight: string;
  accentSoftDark: string;
  accentBorderLight: string;
  accentBorderDark: string;
  includesFrom?: string;
  features: readonly string[];
  billing: Record<BillingMode, PlanBillingOption>;
  status: 'coming_soon' | 'available';
}

export interface PermanentAddon {
  id: string;
  name: string;
  description: string;
  priceLabel: 'Prezzo da definire';
  status: 'coming_soon';
}

export interface ExternalCloudProvider {
  id: ExternalCloudId;
  name: string;
  shortName: string;
  description: string;
  permissionsSummary: string;
  capabilities: readonly string[];
  freeForAll: true;
  requiresVeloceAccount: false;
  autoUpload: false;
  oauthEnabled: false;
  status: 'coming_soon';
}

export interface FeatureComparisonRow {
  id: string;
  label: string;
  category: 'Editor e cloud esterni' | 'Personalizzazione' | 'Documenti';
  free: boolean | string;
  ultra_light: boolean | string;
  bright: boolean | string;
  luminous: boolean | string;
}

export interface AuthProviderPreview {
  id: 'google' | 'apple' | 'email_signin' | 'signup' | 'reset_password';
  label: string;
  description: string;
  enabled: false;
}

export const STRIPE_SANDBOX_PRICE_IDS: Record<PlanId, Record<BillingMode, string>> = {
  ultra_light: {
    monthly: 'price_1UsKjUCySK3I73DjaIRRTN7A',
    pass_30d: 'price_1UsKnrCySK3I73DjQ8dIoNCU',
    annual: 'prod_VuI73cvBIsjTxl',
  },
  bright: {
    monthly: 'price_1UsKmrCySK3I73DjoCdePEJm',
    pass_30d: 'price_1UsKoMCySK3I73Djw9voRFpC',
    annual: 'prod_BrightAnnual',
  },
  luminous: {
    monthly: 'price_1UsKpyCySK3I73DjUIcb5paf',
    pass_30d: 'price_1UsKqOCySK3I73DjZLmcwdWF',
    annual: 'prod_LuminousAnnual',
  },
};

export const BILLING_MODE_META: Record<
  BillingMode,
  {
    label: string;
    summary: string;
    badge: string;
  }
> = {
  monthly: {
    label: 'Mensile',
    summary: 'Abbonamento con rinnovo automatico mensile fino all’annullamento.',
    badge: 'Rinnovo automatico',
  },
  pass_30d: {
    label: 'Pass 30 giorni',
    summary:
      'Pagamento singolo una tantum. Nessun rinnovo automatico. Durata prevista: 30 giorni esatti dall’attivazione.',
    badge: 'Pagamento singolo',
  },
  annual: {
    label: 'Pass Annuale',
    summary: 'Abbonamento annuale con rinnovo ogni 365 giorni e massimo risparmio calcolato.',
    badge: 'Rinnovo ogni 365 giorni · Sconto attivo',
  },
};

export const EXTERNAL_CLOUD_PROVIDERS: readonly ExternalCloudProvider[] = [
  {
    id: 'google_drive',
    name: 'Google Drive',
    shortName: 'Google Drive',
    description:
      'Apri e salva i tuoi PDF utilizzando lo spazio del tuo account Google, senza limiti aggiuntivi imposti da Veloce.',
    permissionsSummary:
      'Accesso OAuth ufficiale ai soli file PDF selezionati o salvati tramite l’editor. Nessuna password richiesta.',
    capabilities: [
      'Apertura di documenti PDF dal proprio Drive',
      'Salvataggio ed esportazione esplicita dei PDF modificati',
      'Scollegamento e revoca delle autorizzazioni in qualsiasi momento',
    ],
    freeForAll: true,
    requiresVeloceAccount: false,
    autoUpload: false,
    oauthEnabled: false,
    status: 'coming_soon',
  },
  {
    id: 'onedrive',
    name: 'Microsoft OneDrive',
    shortName: 'OneDrive',
    description:
      'Apri e salva i tuoi PDF dal tuo spazio personale Microsoft OneDrive, mantenendo il pieno controllo sulle autorizzazioni.',
    permissionsSummary:
      'Autorizzazione OAuth ufficiale con permessi minimi limitati ai documenti scelti dall’utente. Nessuna password richiesta.',
    capabilities: [
      'Apertura di documenti PDF dal proprio OneDrive',
      'Salvataggio su richiesta esplicita dell’utente',
      'Scollegamento rapido e gestione dei permessi',
    ],
    freeForAll: true,
    requiresVeloceAccount: false,
    autoUpload: false,
    oauthEnabled: false,
    status: 'coming_soon',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    shortName: 'Dropbox',
    description:
      'Collega il tuo account Dropbox per aprire, modificare ed esportare i PDF direttamente nel tuo spazio personale.',
    permissionsSummary:
      'Connessione OAuth ufficiale con permessi ristretti ai soli file PDF gestiti dall’utente. Nessuna password richiesta.',
    capabilities: [
      'Apertura di file PDF salvati su Dropbox',
      'Esportazione e salvataggio solo su comando esplicito',
      'Scollegamento e revoca delle autorizzazioni quando vuoi',
    ],
    freeForAll: true,
    requiresVeloceAccount: false,
    autoUpload: false,
    oauthEnabled: false,
    status: 'coming_soon',
  },
];

export const PREMIUM_PLANS: readonly PremiumPlan[] = [
  {
    id: 'ultra_light',
    name: 'Ultra Light',
    tierLabel: 'Essenziale',
    tagline: 'Personalizzazioni avanzate e strumenti riutilizzabili per il lavoro quotidiano.',
    accentHex: '#0EA5E9',
    accentSoftLight: 'bg-sky-500/10 text-sky-700',
    accentSoftDark: 'dark:bg-sky-400/15 dark:text-sky-300',
    accentBorderLight: 'border-sky-500/35',
    accentBorderDark: 'dark:border-sky-400/40',
    features: [
      'Temi esclusivi (Notte OLED, Seppia Riposante, Blu Ardesia) — Disponibile ora',
      'Personalizzazione del colore d’accento — Disponibile ora',
      'Libreria di firme riutilizzabili (fino a 5) — Disponibile ora',
      'Timbri personalizzati rapidi e su misura — Disponibile ora',
      'Modelli PDF personalizzati e pronti all’uso — Disponibile ora',
      'Sincronizzazione preferenze sul profilo — Disponibile ora',
    ],
    billing: {
      monthly: {
        mode: 'monthly',
        label: 'Abbonamento mensile',
        shortLabel: 'Mensile',
        priceEur: 1.99,
        formattedPrice: '1,99 €',
        periodSuffix: '/mese',
        isRecurring: true,
        billingNotice: 'Rinnovo automatico mensile fino all’annullamento.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.monthly,
        checkoutEnabled: true,
      },
      pass_30d: {
        mode: 'pass_30d',
        label: 'Pass di 30 giorni',
        shortLabel: 'Pass 30 giorni',
        priceEur: 1.99,
        formattedPrice: '1,99 €',
        periodSuffix: 'una tantum',
        isRecurring: false,
        billingNotice: 'Pagamento singolo. Nessun rinnovo automatico (30 giorni esatti).',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.pass_30d,
        checkoutEnabled: true,
      },
      annual: {
        mode: 'annual',
        label: 'Pass Annuale (365 giorni)',
        shortLabel: 'Pass Annuale',
        priceEur: 22.00,
        formattedPrice: '22,00 €',
        periodSuffix: '/anno',
        isRecurring: true,
        billingNotice: 'In attesa dei Product ID ufficiali per Bright e Luminous.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.annual,
        checkoutEnabled: false,
      },
    },
    status: 'available',
  },
  {
    id: 'bright',
    name: 'Bright',
    tierLabel: 'Intermedio',
    tagline: 'Pensato per elaborare più PDF, convertire e ottimizzare i documenti.',
    accentHex: '#0066E0',
    accentSoftLight: 'bg-blue-600/10 text-blue-700',
    accentSoftDark: 'dark:bg-blue-500/15 dark:text-blue-300',
    accentBorderLight: 'border-blue-600/45',
    accentBorderDark: 'dark:border-blue-400/50',
    includesFrom: 'Include Ultra Light, più:',
    features: [
      'Elaborazione di più PDF contemporaneamente (Batch) — Disponibile ora',
      'Conversioni avanzate (PDF ↔ Immagini / Testo) — Disponibile ora',
      'Compressione PDF personalizzabile — Disponibile ora',
      'Filigrane personalizzate (testo o immagine) — Disponibile ora',
      'Organizzazione avanzata (dividi e numera pagine) — Disponibile ora',
    ],
    billing: {
      monthly: {
        mode: 'monthly',
        label: 'Abbonamento mensile',
        shortLabel: 'Mensile',
        priceEur: 3.99,
        formattedPrice: '3,99 €',
        periodSuffix: '/mese',
        isRecurring: true,
        billingNotice: 'Rinnovo automatico mensile fino all’annullamento.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.bright.monthly,
        checkoutEnabled: true,
      },
      pass_30d: {
        mode: 'pass_30d',
        label: 'Pass di 30 giorni',
        shortLabel: 'Pass 30 giorni',
        priceEur: 3.99,
        formattedPrice: '3,99 €',
        periodSuffix: 'una tantum',
        isRecurring: false,
        billingNotice: 'Pagamento singolo. Nessun rinnovo automatico (30 giorni esatti).',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.bright.pass_30d,
        checkoutEnabled: true,
      },
      annual: {
        mode: 'annual',
        label: 'Pass Annuale (365 giorni)',
        shortLabel: 'Pass Annuale',
        priceEur: 44.00,
        formattedPrice: '44,00 €',
        periodSuffix: '/anno',
        isRecurring: true,
        billingNotice: 'In attesa dei Product ID ufficiali per Bright e Luminous.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.bright.annual,
        checkoutEnabled: false,
      },
    },
    status: 'available',
  },
  {
    id: 'luminous',
    name: 'Luminous',
    tierLabel: 'Avanzato',
    tagline: 'Il piano più completo per OCR, confronto documenti e automazioni.',
    accentHex: '#7C3AED',
    accentSoftLight: 'bg-violet-600/10 text-violet-700',
    accentSoftDark: 'dark:bg-violet-500/15 dark:text-violet-300',
    accentBorderLight: 'border-violet-600/35',
    accentBorderDark: 'dark:border-violet-400/40',
    includesFrom: 'Include Bright, più:',
    features: [
      'OCR avanzato (Testo ricercabile) — Disponibile ora',
      'Confronto tra documenti PDF — Disponibile ora',
      'Automazioni e flusso multi-documento — Disponibile ora',
      'Rilevamento e rimozione delle pagine vuote — Disponibile ora',
      'Elaborazione professionale di più documenti — Disponibile ora',
    ],
    billing: {
      monthly: {
        mode: 'monthly',
        label: 'Abbonamento mensile',
        shortLabel: 'Mensile',
        priceEur: 5.99,
        formattedPrice: '5,99 €',
        periodSuffix: '/mese',
        isRecurring: true,
        billingNotice: 'Rinnovo automatico mensile fino all’annullamento.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.luminous.monthly,
        checkoutEnabled: true,
      },
      pass_30d: {
        mode: 'pass_30d',
        label: 'Pass di 30 giorni',
        shortLabel: 'Pass 30 giorni',
        priceEur: 5.99,
        formattedPrice: '5,99 €',
        periodSuffix: 'una tantum',
        isRecurring: false,
        billingNotice: 'Pagamento singolo. Nessun rinnovo automatico (30 giorni esatti).',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.luminous.pass_30d,
        checkoutEnabled: true,
      },
      annual: {
        mode: 'annual',
        label: 'Pass Annuale (365 giorni)',
        shortLabel: 'Pass Annuale',
        priceEur: 66.00,
        formattedPrice: '66,00 €',
        periodSuffix: '/anno',
        isRecurring: true,
        billingNotice: 'In attesa dei Product ID ufficiali per Bright e Luminous.',
        stripePriceId: STRIPE_SANDBOX_PRICE_IDS.luminous.annual,
        checkoutEnabled: false,
      },
    },
    status: 'available',
  },
];

export const PERMANENT_ADDONS: readonly PermanentAddon[] = [
  {
    id: 'ocr_advanced',
    name: 'OCR avanzato',
    description: 'Riconoscimento ottico del testo per documenti scansionati e immagini PDF.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
  {
    id: 'compression_advanced',
    name: 'Compressione avanzata',
    description: 'Controllo mirato del bilanciamento tra peso del file e nitidezza.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
  {
    id: 'custom_watermarks',
    name: 'Filigrane personalizzate',
    description: 'Applicazione di filigrane testuali o grafiche su singole o più pagine.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
  {
    id: 'pdf_templates',
    name: 'Modelli PDF personalizzati',
    description: 'Salvataggio e riutilizzo di strutture e pagine ricorrenti.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
  {
    id: 'document_compare',
    name: 'Confronto documenti',
    description: 'Evidenziazione delle differenze tra due versioni dello stesso PDF.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
  {
    id: 'custom_stamps',
    name: 'Timbri personalizzati',
    description: 'Creazione e gestione di timbri pronti da apporre sui documenti.',
    priceLabel: 'Prezzo da definire',
    status: 'coming_soon',
  },
];

export const FEATURE_COMPARISON_ROWS: readonly FeatureComparisonRow[] = [
  {
    id: 'core_editor',
    label: 'Editor PDF completo (testo, evidenzia, disegna, forme, immagini, firma, oscura)',
    category: 'Editor e cloud esterni',
    free: true,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'page_ops',
    label: 'Gestione pagine (ruota, duplica, riordina, unisci, numeri di pagina)',
    category: 'Editor e cloud esterni',
    free: true,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'external_cloud',
    label: 'Integrazioni Google Drive, OneDrive e Dropbox (in arrivo)',
    category: 'Editor e cloud esterni',
    free: true,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'premium_themes',
    label: 'Temi esclusivi e colore d’accento personalizzato (Disponibile ora)',
    category: 'Personalizzazione',
    free: false,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'signatures_stamps',
    label: 'Libreria firme riutilizzabili, timbri e modelli PDF personalizzati (Disponibile ora)',
    category: 'Personalizzazione',
    free: false,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'prefs_sync',
    label: 'Sincronizzazione delle preferenze sul profilo (Disponibile ora)',
    category: 'Personalizzazione',
    free: false,
    ultra_light: true,
    bright: true,
    luminous: true,
  },
  {
    id: 'batch_basic',
    label: 'Elaborazione multipla, conversioni avanzate e compressione personalizzabile (Disponibile ora)',
    category: 'Documenti',
    free: false,
    ultra_light: false,
    bright: true,
    luminous: true,
  },
  {
    id: 'watermarks_org',
    label: 'Filigrane personalizzate e organizzazione avanzata dei documenti (Disponibile ora)',
    category: 'Documenti',
    free: false,
    ultra_light: false,
    bright: true,
    luminous: true,
  },
  {
    id: 'ocr_compare',
    label: 'OCR avanzato e confronto tra documenti PDF (Disponibile ora)',
    category: 'Documenti',
    free: false,
    ultra_light: false,
    bright: false,
    luminous: true,
  },
  {
    id: 'automations',
    label: 'Automazioni ripetitive, rimozione pagine vuote ed elaborazione professionale (Disponibile ora)',
    category: 'Documenti',
    free: false,
    ultra_light: false,
    bright: false,
    luminous: true,
  },
];

export const AUTH_PROVIDERS_PREVIEW: readonly AuthProviderPreview[] = [
  {
    id: 'google',
    label: 'Continua con Google',
    description: 'Accesso rapido previsto con account Google.',
    enabled: false,
  },
  {
    id: 'apple',
    label: 'Continua con Apple',
    description: 'Accesso rapido previsto con Apple Account.',
    enabled: false,
  },
  {
    id: 'email_signin',
    label: 'Accedi con email e password',
    description: 'Autenticazione tradizionale non ancora attiva.',
    enabled: false,
  },
  {
    id: 'signup',
    label: 'Crea account',
    description: 'La registrazione sarà disponibile nella fase successiva.',
    enabled: false,
  },
  {
    id: 'reset_password',
    label: 'Recupera password',
    description: 'Procedura di recupero prevista insieme al sistema account.',
    enabled: false,
  },
];

export function getPlanById(planId: PlanId): PremiumPlan {
  const plan = PREMIUM_PLANS.find((p) => p.id === planId);
  if (!plan) {
    throw new Error(`Unknown plan id: ${planId}`);
  }
  return plan;
}

export function getPlanBillingOption(
  planId: PlanId,
  mode: BillingMode
): PlanBillingOption {
  return getPlanById(planId).billing[mode];
}
