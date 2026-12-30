import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIGHT_FEATURES,
  LUMINOUS_FEATURES,
  MAX_CUSTOM_AUTOMATIONS,
  MAX_CUSTOM_STAMPS,
  MAX_CUSTOM_TEMPLATES,
  MAX_PREMIUM_SIGNATURES,
  ULTRA_LIGHT_FEATURES,
  getPremiumFeatureMeta,
  getTierLabel,
  getTierLevel,
  hasTierAccess,
} from './planPermissions.ts';
import {
  BUILT_IN_TEMPLATES,
  DEFAULT_ACCENT_HEX,
  DEFAULT_EDITOR_PREFERENCES,
  EDITOR_THEMES,
  QUICK_STAMP_PRESETS,
  formatStampDateIt,
  hexToHoverHex,
  hexToRgbTuple,
  isThemeDark,
  mergeEditorPreferences,
  normalizeEditorPreferences,
  sanitizeHexColor,
} from './ultraLightFeatures.ts';

test('getTierLevel maps plans to monotonic numeric levels', () => {
  assert.equal(getTierLevel(null), 0);
  assert.equal(getTierLevel(undefined), 0);
  assert.equal(getTierLevel('free'), 0);
  assert.equal(getTierLevel('ultra_light'), 1);
  assert.equal(getTierLevel('bright'), 2);
  assert.equal(getTierLevel('luminous'), 3);
});

test('hasTierAccess unlocks ultra_light, bright, and luminous features monotonically', () => {
  assert.equal(hasTierAccess('free', 'ultra_light'), false);
  assert.equal(hasTierAccess(null, 'ultra_light'), false);
  assert.equal(hasTierAccess('ultra_light', 'ultra_light'), true);
  assert.equal(hasTierAccess('bright', 'ultra_light'), true);
  assert.equal(hasTierAccess('luminous', 'ultra_light'), true);

  assert.equal(hasTierAccess('ultra_light', 'bright'), false);
  assert.equal(hasTierAccess('bright', 'bright'), true);
  assert.equal(hasTierAccess('luminous', 'bright'), true);

  assert.equal(hasTierAccess('bright', 'luminous'), false);
  assert.equal(hasTierAccess('luminous', 'luminous'), true);
});

test('getTierLabel returns clean Italian plan names', () => {
  assert.equal(getTierLabel('free'), 'Gratuito');
  assert.equal(getTierLabel('ultra_light'), 'Ultra Light');
  assert.equal(getTierLabel('bright'), 'Bright');
  assert.equal(getTierLabel('luminous'), 'Luminous');
});

test('Ultra Light, Bright, and Luminous metadata constants define all features and safe caps', () => {
  assert.equal(MAX_PREMIUM_SIGNATURES, 5);
  assert.equal(MAX_CUSTOM_TEMPLATES, 6);
  assert.equal(MAX_CUSTOM_STAMPS, 12);
  assert.equal(MAX_CUSTOM_AUTOMATIONS, 5);

  assert.deepEqual(Object.keys(ULTRA_LIGHT_FEATURES).sort(), [
    'preferences_sync',
    'signatures_library',
    'stamps',
    'templates',
    'themes',
  ]);
  for (const meta of Object.values(ULTRA_LIGHT_FEATURES)) {
    assert.equal(meta.minTier, 'ultra_light');
  }
  assert.deepEqual(Object.keys(BRIGHT_FEATURES).sort(), [
    'batch_pdf',
    'compress_pdf',
    'convert_pdf',
    'organize_pages',
    'watermark',
  ]);
  for (const meta of Object.values(BRIGHT_FEATURES)) {
    assert.equal(meta.minTier, 'bright');
  }
  assert.deepEqual(Object.keys(LUMINOUS_FEATURES).sort(), [
    'automations',
    'blank_pages',
    'compare_pdf',
    'ocr_pdf',
  ]);
  for (const meta of Object.values(LUMINOUS_FEATURES)) {
    assert.equal(meta.minTier, 'luminous');
  }

  assert.equal(getPremiumFeatureMeta('watermark').minTier, 'bright');
  assert.equal(getPremiumFeatureMeta('themes').minTier, 'ultra_light');
  assert.equal(getPremiumFeatureMeta('ocr_pdf').minTier, 'luminous');
  assert.equal(getPremiumFeatureMeta('automations').minTier, 'luminous');
});

test('EDITOR_THEMES includes 2 free themes and 3 exclusive Ultra Light themes', () => {
  assert.equal(EDITOR_THEMES.length, 5);
  assert.deepEqual(
    EDITOR_THEMES.filter((t) => !t.premium).map((t) => t.id),
    ['light', 'dark']
  );
  assert.deepEqual(
    EDITOR_THEMES.filter((t) => t.premium).map((t) => t.id),
    ['oled', 'sepia', 'slate']
  );
  assert.equal(isThemeDark('oled'), true);
  assert.equal(isThemeDark('slate'), true);
  assert.equal(isThemeDark('sepia'), false);
});

test('color helpers sanitize hex codes and compute RGB and hover colors', () => {
  assert.equal(sanitizeHexColor('#0af'), '#00AAFF');
  assert.equal(sanitizeHexColor('#0d9488'), '#0D9488');
  assert.equal(sanitizeHexColor('invalid'), DEFAULT_ACCENT_HEX);
  assert.deepEqual(hexToRgbTuple('#0066E0'), [0, 102, 224]);
  assert.equal(hexToHoverHex('#FFFFFF', 0.5), '#808080');
});

test('stamp presets, template catalog, and date formatting are valid', () => {
  assert.equal(QUICK_STAMP_PRESETS.length, 5);
  assert.equal(BUILT_IN_TEMPLATES.length, 4);
  assert.deepEqual(
    BUILT_IN_TEMPLATES.map((t) => t.id),
    ['invoice', 'contract', 'quote', 'letter']
  );
  assert.equal(formatStampDateIt(new Date(2026, 11, 5)), '05/12/2026');
});

test('normalizeEditorPreferences and mergeEditorPreferences sanitize stamps, automations, and respect updatedAt', () => {
  const normalized = normalizeEditorPreferences({
    theme: 'invalid-theme',
    accentColor: '#abc',
    defaultFontSize: 999,
    customStamps: [
      { id: 's1', text: '  bozza  ', color: '#dc2626', shape: 'circle', includeDate: true },
      { id: 's2', text: '   ', color: '#000000' },
    ],
    customAutomations: [
      {
        id: 'wf1',
        name: '  Flusso Contratto  ',
        createdAtMs: 123,
        steps: [
          { id: 'st1', type: 'watermark', enabled: true, watermarkText: 'BOZZA' },
          { id: 'st2', type: 'unknown_action', enabled: true },
        ],
      },
      { id: 'wf_empty', name: 'Vuoto', steps: [] },
    ],
    updatedAt: 100,
  });

  assert.equal(normalized.theme, 'light');
  assert.equal(normalized.accentColor, '#AABBCC');
  assert.equal(normalized.defaultFontSize, 16);
  assert.equal(normalized.customStamps.length, 1);
  assert.equal(normalized.customStamps[0].text, 'BOZZA');
  assert.equal(normalized.customStamps[0].shape, 'circle');
  assert.equal(normalized.customAutomations?.length, 1);
  assert.equal(normalized.customAutomations?.[0].name, 'Flusso Contratto');
  assert.equal(normalized.customAutomations?.[0].steps.length, 1);
  assert.equal(normalized.customAutomations?.[0].steps[0].type, 'watermark');

  const older = { ...DEFAULT_EDITOR_PREFERENCES, theme: 'light' as const, updatedAt: 50 };
  const newer = { ...DEFAULT_EDITOR_PREFERENCES, theme: 'oled' as const, updatedAt: 200 };
  assert.equal(mergeEditorPreferences(older, newer).theme, 'oled');
  assert.equal(mergeEditorPreferences(newer, older).theme, 'oled');
  assert.equal(mergeEditorPreferences(older, null).theme, 'light');
});
