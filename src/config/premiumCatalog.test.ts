import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTH_PROVIDERS_PREVIEW,
  EXTERNAL_CLOUD_PROVIDERS,
  FEATURE_COMPARISON_ROWS,
  PERMANENT_ADDONS,
  PREMIUM_PLANS,
  STRIPE_SANDBOX_PRICE_IDS,
  getPlanBillingOption,
} from './premiumCatalog.ts';

test('STRIPE_SANDBOX_PRICE_IDS contains the 6 exact configured sandbox identifiers with zero duplicates', () => {
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.ultra_light.monthly, 'price_1UsKjUCySK3I73DjaIRRTN7A');
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.ultra_light.pass_30d, 'price_1UsKnrCySK3I73DjQ8dIoNCU');
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.bright.monthly, 'price_1UsKmrCySK3I73DjoCdePEJm');
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.bright.pass_30d, 'price_1UsKoMCySK3I73Djw9voRFpC');
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.luminous.monthly, 'price_1UsKpyCySK3I73DjUIcb5paf');
  assert.equal(STRIPE_SANDBOX_PRICE_IDS.luminous.pass_30d, 'price_1UsKqOCySK3I73DjZLmcwdWF');

  const allIds = Object.values(STRIPE_SANDBOX_PRICE_IDS).flatMap((v) => [
    v.monthly,
    v.pass_30d,
  ]);
  assert.equal(allIds.length, 6);
  assert.equal(new Set(allIds).size, 6);
});

test('all billing options keep checkout disabled, preserve prices, and contain no proprietary cloud quotas', () => {
  const expectedPrices = {
    ultra_light: 1.99,
    bright: 3.99,
    luminous: 5.99,
  } as const;

  for (const plan of PREMIUM_PLANS) {
    const monthly = getPlanBillingOption(plan.id, 'monthly');
    const pass30 = getPlanBillingOption(plan.id, 'pass_30d');

    assert.equal(monthly.priceEur, expectedPrices[plan.id]);
    assert.equal(pass30.priceEur, expectedPrices[plan.id]);
    assert.equal(monthly.isRecurring, true);
    assert.equal(pass30.isRecurring, false);
    assert.equal(monthly.checkoutEnabled, false);
    assert.equal(pass30.checkoutEnabled, false);
    assert.equal(monthly.stripePriceId, STRIPE_SANDBOX_PRICE_IDS[plan.id].monthly);
    assert.equal(pass30.stripePriceId, STRIPE_SANDBOX_PRICE_IDS[plan.id].pass_30d);
    assert.equal(plan.status, 'available');

    const serialized = JSON.stringify(plan);
    assert.doesNotMatch(serialized, /250 MB|2 GB|10 GB|90 giorni|revocabili/i);
  }
});

test('external cloud providers are exclusively Google Drive, OneDrive, and Dropbox — free for all and OAuth-disabled in preview', () => {
  assert.deepEqual(
    EXTERNAL_CLOUD_PROVIDERS.map((p) => p.id),
    ['google_drive', 'onedrive', 'dropbox']
  );

  for (const provider of EXTERNAL_CLOUD_PROVIDERS) {
    assert.equal(provider.freeForAll, true);
    assert.equal(provider.requiresVeloceAccount, false);
    assert.equal(provider.autoUpload, false);
    assert.equal(provider.oauthEnabled, false);
    assert.equal(provider.status, 'coming_soon');
  }

  const externalRow = FEATURE_COMPARISON_ROWS.find((r) => r.id === 'external_cloud');
  assert.ok(externalRow);
  assert.equal(externalRow.free, true);
  assert.equal(externalRow.ultra_light, true);
  assert.equal(externalRow.bright, true);
  assert.equal(externalRow.luminous, true);
  assert.doesNotMatch(
    JSON.stringify(FEATURE_COMPARISON_ROWS),
    /250 MB|2 GB|10 GB|90 giorni|revocabili/i
  );
});

test('permanent add-ons define no invented prices and auth preview providers stay strictly disabled', () => {
  assert.equal(PERMANENT_ADDONS.length, 6);
  for (const addon of PERMANENT_ADDONS) {
    assert.equal(addon.priceLabel, 'Prezzo da definire');
    assert.equal(addon.status, 'coming_soon');
  }
  assert.equal(AUTH_PROVIDERS_PREVIEW.length, 5);
  assert.ok(AUTH_PROVIDERS_PREVIEW.every((p) => p.enabled === false));
});
