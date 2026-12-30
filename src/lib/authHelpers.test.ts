import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FREE_PROFILE,
  formatBillingModeLabel,
  formatPeriodEndIt,
  formatPlanLabel,
  mapSupabaseAuthError,
  normalizeUserProfile,
  resolveSupabaseEnv,
} from './authHelpers.ts';

test('resolveSupabaseEnv safely rejects missing, malformed, or placeholder env vars', () => {
  assert.deepEqual(resolveSupabaseEnv(undefined, undefined), {
    url: '',
    anonKey: '',
    isConfigured: false,
  });
  assert.deepEqual(resolveSupabaseEnv('', 'sb_publishable_123'), {
    url: '',
    anonKey: '',
    isConfigured: false,
  });
  assert.deepEqual(resolveSupabaseEnv('not-a-url', 'sb_publishable_123'), {
    url: '',
    anonKey: '',
    isConfigured: false,
  });
  assert.deepEqual(resolveSupabaseEnv('https://example.supabase.co', 'YOUR_ANON_KEY'), {
    url: '',
    anonKey: '',
    isConfigured: false,
  });
  assert.deepEqual(resolveSupabaseEnv('ftp://example.org', 'sb_publishable_123'), {
    url: '',
    anonKey: '',
    isConfigured: false,
  });
});

test('resolveSupabaseEnv accepts valid public Supabase URL and publishable key', () => {
  const res = resolveSupabaseEnv(
    '  https://project-ref.supabase.co  ',
    '  sb_publishable_valid_key  '
  );
  assert.equal(res.isConfigured, true);
  assert.equal(res.url, 'https://project-ref.supabase.co');
  assert.equal(res.anonKey, 'sb_publishable_valid_key');
});

test('normalizeUserProfile safely falls back to free for missing or invalid rows', () => {
  assert.deepEqual(normalizeUserProfile(null), DEFAULT_FREE_PROFILE);
  assert.deepEqual(normalizeUserProfile(undefined), DEFAULT_FREE_PROFILE);
  assert.deepEqual(normalizeUserProfile('invalid'), DEFAULT_FREE_PROFILE);
  assert.deepEqual(
    normalizeUserProfile({ plan: 'enterprise', billing_mode: 'monthly', current_period_end: '2027-01-01' }),
    DEFAULT_FREE_PROFILE
  );
  assert.deepEqual(
    normalizeUserProfile({ plan: 'free', billing_mode: 'monthly', current_period_end: '2027-01-01T00:00:00Z' }),
    DEFAULT_FREE_PROFILE
  );
});

test('normalizeUserProfile preserves valid paid plans, billing modes, and dates', () => {
  const normalized = normalizeUserProfile({
    plan: 'bright',
    billing_mode: 'pass_30d',
    current_period_end: '2027-02-15T12:00:00.000Z',
  });
  assert.equal(normalized.plan, 'bright');
  assert.equal(normalized.billing_mode, 'pass_30d');
  assert.equal(normalized.current_period_end, '2027-02-15T12:00:00.000Z');
});

test('profile formatting helpers return exact requested Italian labels', () => {
  assert.equal(formatPlanLabel('free'), 'Gratuito');
  assert.equal(formatPlanLabel('ultra_light'), 'Ultra Light');
  assert.equal(formatPlanLabel('bright'), 'Bright');
  assert.equal(formatPlanLabel('luminous'), 'Luminous');

  assert.equal(formatBillingModeLabel(null), 'Nessuna');
  assert.equal(formatBillingModeLabel('monthly'), 'Abbonamento mensile');
  assert.equal(formatBillingModeLabel('pass_30d'), 'Pass 30 giorni');

  assert.equal(formatPeriodEndIt(null), 'Nessuna scadenza');
  assert.equal(formatPeriodEndIt('invalid-date'), 'Nessuna scadenza');
  assert.match(formatPeriodEndIt('2027-02-15T12:00:00.000Z'), /2027/);
});

test('mapSupabaseAuthError translates common errors into clear Italian copy', () => {
  assert.match(
    mapSupabaseAuthError('Unsupported provider: provider is not enabled', 'Google'),
    /Google.*non è ancora stato attivato/i
  );
  assert.match(
    mapSupabaseAuthError('Unsupported provider: provider is not enabled', 'Apple'),
    /Apple.*non è ancora stato attivato/i
  );
  assert.match(
    mapSupabaseAuthError('access_denied', 'Google'),
    /annullato/i
  );
  assert.match(mapSupabaseAuthError('Invalid login credentials'), /non corrette/i);
  assert.match(mapSupabaseAuthError('Email not confirmed'), /confermata/i);
  assert.match(mapSupabaseAuthError('User already registered'), /esiste già/i);
  assert.match(mapSupabaseAuthError('Password should be at least 6 characters'), /6 caratteri/i);
  assert.match(mapSupabaseAuthError('Something unexpected happened'), /riprova/i);
});

test('supabase client module gracefully falls back to null when env vars are absent', async () => {
  const mod = await import('./supabase.ts');
  assert.equal(mod.isSupabaseConfigured, false);
  assert.equal(mod.supabase, null);
});
