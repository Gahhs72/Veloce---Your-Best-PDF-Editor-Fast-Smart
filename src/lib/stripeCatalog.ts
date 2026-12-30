import {
  STRIPE_SANDBOX_PRICE_IDS,
  type BillingMode,
  type PlanId,
} from '../config/premiumCatalog.ts';

export type StripeCheckoutMode = 'subscription' | 'payment';

export interface ResolvedStripePrice {
  priceId: string;
  planId: PlanId;
  billingMode: BillingMode;
  checkoutMode: StripeCheckoutMode;
}

export interface ProfileDbUpdate {
  plan: 'free' | PlanId;
  billing_mode: 'none' | BillingMode;
  stripe_customer_id?: string | null;
  current_period_end: string | null;
  updated_at: string;
}

const VALID_PLAN_IDS = new Set<PlanId>(['ultra_light', 'bright', 'luminous']);

const PRICE_LOOKUP: ReadonlyMap<string, ResolvedStripePrice> = (() => {
  const map = new Map<string, ResolvedStripePrice>();
  for (const planId of Object.keys(STRIPE_SANDBOX_PRICE_IDS) as PlanId[]) {
    const entry = STRIPE_SANDBOX_PRICE_IDS[planId];
    map.set(entry.monthly, {
      priceId: entry.monthly,
      planId,
      billingMode: 'monthly',
      checkoutMode: 'subscription',
    });
    map.set(entry.pass_30d, {
      priceId: entry.pass_30d,
      planId,
      billingMode: 'pass_30d',
      checkoutMode: 'payment',
    });
    map.set(entry.annual, {
      priceId: entry.annual,
      planId,
      billingMode: 'annual',
      checkoutMode: 'subscription',
    });
  }
  return map;
})();

/**
 * Strictly validates that a priceId matches one of the authorized sandbox Price IDs
 * or product IDs in `src/config/premiumCatalog.ts`. Returns null for any unknown or malformed value.
 */
export function resolveStripePrice(rawPriceId: unknown): ResolvedStripePrice | null {
  if (typeof rawPriceId !== 'string') return null;
  const trimmed = rawPriceId.trim();
  if (!trimmed) return null;
  return PRICE_LOOKUP.get(trimmed) ?? null;
}

export function isValidPlanId(raw: unknown): raw is PlanId {
  return typeof raw === 'string' && VALID_PLAN_IDS.has(raw as PlanId);
}

export function isValidBillingMode(raw: unknown): raw is BillingMode {
  return raw === 'monthly' || raw === 'pass_30d' || raw === 'annual';
}

export function computePass30DaysIso(nowMs: number = Date.now()): string {
  return new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
}

export function computeAnnualDaysIso(nowMs: number = Date.now()): string {
  return new Date(nowMs + 365 * 24 * 60 * 60 * 1000).toISOString();
}

export function extractSubscriptionPeriodEndIso(
  subscription: {
    current_period_end?: number | null;
    items?: { data?: Array<{ current_period_end?: number | null }> } | null;
  } | null | undefined,
  fallbackNowMs?: number
): string {
  const topLevel = subscription?.current_period_end;
  if (typeof topLevel === 'number' && Number.isFinite(topLevel) && topLevel > 0) {
    return new Date(topLevel * 1000).toISOString();
  }
  const itemLevel = subscription?.items?.data?.[0]?.current_period_end;
  if (typeof itemLevel === 'number' && Number.isFinite(itemLevel) && itemLevel > 0) {
    return new Date(itemLevel * 1000).toISOString();
  }
  return computePass30DaysIso(fallbackNowMs);
}

export function resolvePlanFromMetadataOrPrice(
  metadata: Record<string, string | null | undefined> | null | undefined,
  priceId?: string | null
): { planId: PlanId; billingMode: BillingMode } | null {
  const metaPlan = metadata?.planId;
  const metaBilling = metadata?.billingMode;
  if (isValidPlanId(metaPlan) && isValidBillingMode(metaBilling)) {
    return { planId: metaPlan, billingMode: metaBilling };
  }

  const fromMetaPrice = resolveStripePrice(metadata?.priceId);
  if (fromMetaPrice) {
    return { planId: fromMetaPrice.planId, billingMode: fromMetaPrice.billingMode };
  }

  const fromArgPrice = resolveStripePrice(priceId);
  if (fromArgPrice) {
    return { planId: fromArgPrice.planId, billingMode: fromArgPrice.billingMode };
  }

  return null;
}

export interface CheckoutSessionMappingInput {
  clientReferenceId?: string | null;
  customerId?: string | null;
  metadata?: Record<string, string | null | undefined> | null;
  lineItemPriceId?: string | null;
  subscriptionPeriodEndIso?: string | null;
}

export function buildProfileUpdateFromCheckoutSession(
  input: CheckoutSessionMappingInput,
  nowMs: number = Date.now()
): { userId: string; update: ProfileDbUpdate } | null {
  const userId = (input.metadata?.userId || input.clientReferenceId || '').trim();
  if (!userId) return null;

  const resolved = resolvePlanFromMetadataOrPrice(input.metadata, input.lineItemPriceId);
  if (!resolved) return null;

  const currentPeriodEnd =
    resolved.billingMode === 'pass_30d'
      ? computePass30DaysIso(nowMs)
      : resolved.billingMode === 'annual'
        ? input.subscriptionPeriodEndIso || computeAnnualDaysIso(nowMs)
        : input.subscriptionPeriodEndIso || computePass30DaysIso(nowMs);

  const update: ProfileDbUpdate = {
    plan: resolved.planId,
    billing_mode: resolved.billingMode,
    current_period_end: currentPeriodEnd,
    updated_at: new Date(nowMs).toISOString(),
  };

  if (typeof input.customerId === 'string' && input.customerId.trim()) {
    update.stripe_customer_id = input.customerId.trim();
  }

  return { userId, update };
}

export function buildProfileUpdateFromSubscription(
  input: {
    status?: string | null;
    metadata?: Record<string, string | null | undefined> | null;
    priceId?: string | null;
    customerId?: string | null;
    periodEndIso?: string | null;
  },
  nowMs: number = Date.now()
): { userId: string | null; customerId: string | null; update: ProfileDbUpdate } | null {
  const userId = (input.metadata?.userId || '').trim() || null;
  const customerId = (input.customerId || '').trim() || null;
  if (!userId && !customerId) return null;

  const isActive = input.status === 'active' || input.status === 'trialing';
  if (!isActive) {
    return null;
  }

  const resolved = resolvePlanFromMetadataOrPrice(input.metadata, input.priceId);
  if (!resolved) return null;

  const update: ProfileDbUpdate = {
    plan: resolved.planId,
    billing_mode: resolved.billingMode,
    current_period_end:
      input.periodEndIso ||
      (resolved.billingMode === 'annual'
        ? computeAnnualDaysIso(nowMs)
        : computePass30DaysIso(nowMs)),
    updated_at: new Date(nowMs).toISOString(),
  };

  if (customerId) {
    update.stripe_customer_id = customerId;
  }

  return { userId, customerId, update };
}

export function buildResetProfileUpdate(nowMs: number = Date.now()): ProfileDbUpdate {
  return {
    plan: 'free',
    billing_mode: 'none',
    current_period_end: null,
    updated_at: new Date(nowMs).toISOString(),
  };
}

/**
 * Resolves a safe HTTP(S) origin for Stripe success_url / cancel_url without
 * permitting open redirects to arbitrary external hosts.
 */
export function resolveSafeAppOrigin(options: {
  envAppUrl?: string | undefined;
  originHeader?: string | undefined;
  hostHeader?: string | undefined;
  forwardedProto?: string | undefined;
  protocol?: string | undefined;
}): string {
  const candidates = [options.originHeader, options.envAppUrl];

  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        // Ensure Origin matches expected domains or current host
        if (raw === options.originHeader && options.hostHeader) {
          const expectedHost = options.hostHeader.split(',')[0].trim().toLowerCase();
          if (parsed.host.toLowerCase() !== expectedHost) {
            continue;
          }
        }
        return parsed.origin;
      }
    } catch {
      // Ignore malformed candidate
    }
  }

  if (options.hostHeader) {
    const cleanHost = options.hostHeader.split(',')[0].trim();
    const isSafeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(cleanHost);
    if (isSafeHost) {
      const rawProto = (options.forwardedProto || options.protocol || 'https')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto = rawProto === 'http' ? 'http' : 'https';
      return `${proto}://${cleanHost}`;
    }
  }

  return 'https://velocepdf.ai.studio';
}
