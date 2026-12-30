import assert from 'node:assert/strict';
import test from 'node:test';
import { STRIPE_SANDBOX_PRICE_IDS } from '../config/premiumCatalog.ts';
import {
  buildProfileUpdateFromCheckoutSession,
  buildProfileUpdateFromSubscription,
  buildResetProfileUpdate,
  computePass30DaysIso,
  extractSubscriptionPeriodEndIso,
  resolveSafeAppOrigin,
  resolveStripePrice,
} from './stripeCatalog.ts';

test('resolveStripePrice maps all 6 authorized sandbox Price IDs and selects exact Stripe mode', () => {
  const cases = [
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.monthly,
      planId: 'ultra_light',
      billingMode: 'monthly',
      checkoutMode: 'subscription',
    },
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.pass_30d,
      planId: 'ultra_light',
      billingMode: 'pass_30d',
      checkoutMode: 'payment',
    },
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.bright.monthly,
      planId: 'bright',
      billingMode: 'monthly',
      checkoutMode: 'subscription',
    },
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.bright.pass_30d,
      planId: 'bright',
      billingMode: 'pass_30d',
      checkoutMode: 'payment',
    },
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.luminous.monthly,
      planId: 'luminous',
      billingMode: 'monthly',
      checkoutMode: 'subscription',
    },
    {
      priceId: STRIPE_SANDBOX_PRICE_IDS.luminous.pass_30d,
      planId: 'luminous',
      billingMode: 'pass_30d',
      checkoutMode: 'payment',
    },
  ] as const;

  for (const c of cases) {
    assert.deepEqual(resolveStripePrice(c.priceId), c);
  }
});

test('resolveStripePrice strictly rejects unauthorized, empty, or malformed Price IDs', () => {
  assert.equal(resolveStripePrice('price_fake_123'), null);
  assert.equal(resolveStripePrice(''), null);
  assert.equal(resolveStripePrice('   '), null);
  assert.equal(resolveStripePrice(undefined), null);
  assert.equal(resolveStripePrice(null), null);
  assert.equal(resolveStripePrice(12345), null);
});

test('buildProfileUpdateFromCheckoutSession computes +30 days for pass_30d and uses subscription end for monthly', () => {
  const fixedNow = Date.UTC(2026, 11, 30, 12, 0, 0);
  const expected30Days = computePass30DaysIso(fixedNow);

  const passResult = buildProfileUpdateFromCheckoutSession(
    {
      clientReferenceId: 'user-123',
      customerId: 'cus_abc',
      metadata: {
        userId: 'user-123',
        planId: 'bright',
        billingMode: 'pass_30d',
        priceId: STRIPE_SANDBOX_PRICE_IDS.bright.pass_30d,
      },
    },
    fixedNow
  );

  assert.ok(passResult);
  assert.equal(passResult.userId, 'user-123');
  assert.equal(passResult.update.plan, 'bright');
  assert.equal(passResult.update.billing_mode, 'pass_30d');
  assert.equal(passResult.update.stripe_customer_id, 'cus_abc');
  assert.equal(passResult.update.current_period_end, expected30Days);

  const subEnd = '2027-01-30T12:00:00.000Z';
  const monthlyResult = buildProfileUpdateFromCheckoutSession(
    {
      clientReferenceId: 'user-456',
      customerId: 'cus_xyz',
      metadata: {
        priceId: STRIPE_SANDBOX_PRICE_IDS.luminous.monthly,
      },
      subscriptionPeriodEndIso: subEnd,
    },
    fixedNow
  );

  assert.ok(monthlyResult);
  assert.equal(monthlyResult.userId, 'user-456');
  assert.equal(monthlyResult.update.plan, 'luminous');
  assert.equal(monthlyResult.update.billing_mode, 'monthly');
  assert.equal(monthlyResult.update.stripe_customer_id, 'cus_xyz');
  assert.equal(monthlyResult.update.current_period_end, subEnd);
});

test('buildProfileUpdateFromCheckoutSession returns null when userId or valid plan is missing', () => {
  assert.equal(
    buildProfileUpdateFromCheckoutSession({
      metadata: { planId: 'bright', billingMode: 'monthly' },
    }),
    null
  );
  assert.equal(
    buildProfileUpdateFromCheckoutSession({
      clientReferenceId: 'user-123',
      metadata: { priceId: 'price_invalid' },
    }),
    null
  );
});

test('buildProfileUpdateFromSubscription handles active/trialing and ignores inactive statuses', () => {
  const fixedNow = Date.UTC(2026, 11, 30, 12, 0, 0);
  const periodIso = extractSubscriptionPeriodEndIso({
    items: { data: [{ current_period_end: Math.floor(fixedNow / 1000) + 86400 * 31 }] },
  });

  const active = buildProfileUpdateFromSubscription(
    {
      status: 'active',
      customerId: 'cus_1',
      priceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.monthly,
      periodEndIso: periodIso,
    },
    fixedNow
  );
  assert.ok(active);
  assert.equal(active.update.plan, 'ultra_light');
  assert.equal(active.update.billing_mode, 'monthly');
  assert.equal(active.update.current_period_end, periodIso);

  const inactive = buildProfileUpdateFromSubscription(
    {
      status: 'past_due',
      customerId: 'cus_1',
      priceId: STRIPE_SANDBOX_PRICE_IDS.ultra_light.monthly,
    },
    fixedNow
  );
  assert.equal(inactive, null);
});

test('buildResetProfileUpdate resets profile cleanly to free, none, null', () => {
  const fixedNow = Date.UTC(2026, 11, 30, 12, 0, 0);
  assert.deepEqual(buildResetProfileUpdate(fixedNow), {
    plan: 'free',
    billing_mode: 'none',
    current_period_end: null,
    updated_at: new Date(fixedNow).toISOString(),
  });
});

test('resolveSafeAppOrigin blocks mismatched spoofed Origin headers and falls back safely', () => {
  assert.equal(
    resolveSafeAppOrigin({
      originHeader: 'https://evil.example.com',
      hostHeader: 'localhost:3000',
      protocol: 'http',
    }),
    'http://localhost:3000'
  );
  assert.equal(
    resolveSafeAppOrigin({
      originHeader: 'http://localhost:3000',
      hostHeader: 'localhost:3000',
      protocol: 'http',
    }),
    'http://localhost:3000'
  );
  assert.equal(
    resolveSafeAppOrigin({
      envAppUrl: 'https://velocepdf.ai.studio',
      hostHeader: 'velocepdf.ai.studio',
    }),
    'https://velocepdf.ai.studio'
  );
});
