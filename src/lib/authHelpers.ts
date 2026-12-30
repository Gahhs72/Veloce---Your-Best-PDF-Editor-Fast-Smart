import type { BillingMode, PlanId } from '../config/premiumCatalog';

export type UserPlanId = 'free' | PlanId;
export type UserBillingMode = BillingMode | null;

export interface UserProfile {
  plan: UserPlanId;
  billing_mode: UserBillingMode;
  current_period_end: string | null;
}

export const DEFAULT_FREE_PROFILE: UserProfile = {
  plan: 'free',
  billing_mode: null,
  current_period_end: null,
};

export interface SupabaseEnvCheck {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

/**
 * Validates public Supabase environment values without throwing.
 * Rejects empty strings, placeholder strings, and non-HTTP(S) URLs.
 */
export function resolveSupabaseEnv(
  rawUrl: unknown,
  rawAnonKey: unknown
): SupabaseEnvCheck {
  const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const anonKey = typeof rawAnonKey === 'string' ? rawAnonKey.trim() : '';

  if (!url || !anonKey) {
    return { url: '', anonKey: '', isConfigured: false };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { url: '', anonKey: '', isConfigured: false };
  }

  const isValidProtocol =
    parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
  const looksPlaceholder =
    /YOUR_SUPABASE|MY_SUPABASE|example\.com/i.test(url) ||
    /YOUR_ANON|MY_ANON|placeholder/i.test(anonKey);

  if (!isValidProtocol || looksPlaceholder) {
    return { url: '', anonKey: '', isConfigured: false };
  }

  return { url, anonKey, isConfigured: true };
}

const VALID_PLANS = new Set<UserPlanId>(['free', 'ultra_light', 'bright', 'luminous']);

/**
 * Normalizes a row returned from `public.profiles` (or null/undefined/malformed)
 * into a safe `UserProfile`, always falling back to `free` if missing or invalid.
 */
export function normalizeUserProfile(row: unknown): UserProfile {
  if (!row || typeof row !== 'object') {
    return { ...DEFAULT_FREE_PROFILE };
  }

  const record = row as Record<string, unknown>;
  const rawPlan = typeof record.plan === 'string' ? record.plan.trim().toLowerCase() : '';
  const plan: UserPlanId = VALID_PLANS.has(rawPlan as UserPlanId)
    ? (rawPlan as UserPlanId)
    : 'free';

  let billing_mode: UserBillingMode = null;
  if (
    record.billing_mode === 'monthly' ||
    record.billing_mode === 'pass_30d' ||
    record.billing_mode === 'annual'
  ) {
    billing_mode = record.billing_mode;
  }

  let current_period_end: string | null = null;
  if (typeof record.current_period_end === 'string' && record.current_period_end.trim()) {
    const parsedDate = new Date(record.current_period_end);
    if (!Number.isNaN(parsedDate.getTime())) {
      current_period_end = parsedDate.toISOString();
    }
  }

  return {
    plan,
    billing_mode: plan === 'free' ? null : billing_mode,
    current_period_end: plan === 'free' ? null : current_period_end,
  };
}

export function formatPlanLabel(plan: UserPlanId): string {
  switch (plan) {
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

export function formatBillingModeLabel(billingMode: UserBillingMode): string {
  switch (billingMode) {
    case 'monthly':
      return 'Abbonamento mensile';
    case 'pass_30d':
      return 'Pass 30 giorni';
    case 'annual':
      return 'Pass Annuale (365 giorni)';
    default:
      return 'Nessuna';
  }
}

export function formatPeriodEndIt(isoDate: string | null): string {
  if (!isoDate) return 'Nessuna scadenza';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Nessuna scadenza';
  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/**
 * Translates common Supabase Auth error messages into clear Italian messages
 * without exposing stack traces or internal details.
 */
export function mapSupabaseAuthError(
  rawMessage: string | undefined,
  providerName?: 'Google' | 'Apple'
): string {
  const msg = (rawMessage ?? '').toLowerCase();

  if (
    msg.includes('provider is not enabled') ||
    msg.includes('unsupported provider') ||
    msg.includes('validation_failed') && msg.includes('provider')
  ) {
    const label = providerName ? `con ${providerName}` : 'con questo servizio';
    return `L’accesso ${label} non è ancora stato attivato. Nel frattempo puoi accedere o registrarti con email e password.`;
  }
  if (msg.includes('access_denied') || msg.includes('canceled') || msg.includes('cancelled')) {
    const label = providerName ? `con ${providerName}` : '';
    return `Accesso ${label} annullato. Puoi riprovare oppure usare email e password.`.replace(/\s+/g, ' ');
  }
  if (msg.includes('invalid login credentials')) {
    return 'Email o password non corrette. Verifica i dati e riprova.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Email non ancora confermata. Apri il link ricevuto nella tua casella di posta.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Esiste già un account registrato con questa email. Prova ad accedere.';
  }
  if (msg.includes('password should be at least') || msg.includes('weak password')) {
    return 'La password è troppo debole. Usa almeno 6 caratteri.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
    return 'Inserisci un indirizzo email valido.';
  }
  if (
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('for security purposes')
  ) {
    return 'Troppi tentativi ravvicinati. Attendi qualche istante e riprova.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Errore di connessione al servizio di autenticazione. Riprova tra poco.';
  }

  return 'Impossibile completare l’operazione in questo momento. Riprova tra poco.';
}
