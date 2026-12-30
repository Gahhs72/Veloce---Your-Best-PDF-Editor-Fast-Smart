import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Cloud, Lock } from 'lucide-react';
import { hasTierAccess, type UltraLightFeatureId } from '../lib/planPermissions';
import type { UserPlanId } from '../lib/authHelpers';
import {
  ACCENT_PRESETS,
  EDITOR_THEMES,
  type EditorThemeId,
} from '../lib/ultraLightFeatures';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface ThemePopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  userPlan: UserPlanId;
  isAuthenticated: boolean;
  theme: EditorThemeId;
  accentColor: string;
  syncStatus: 'idle' | 'saving' | 'synced' | 'error';
  suppressEscape?: boolean;
  onClose: () => void;
  onSelectTheme: (theme: EditorThemeId) => void;
  onSelectAccentColor: (hex: string) => void;
  onForceSyncPreferences: () => void;
  onRequireUpgrade: (featureId: UltraLightFeatureId) => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const ThemePopover: React.FC<ThemePopoverProps> = ({
  open,
  anchorRef,
  userPlan,
  isAuthenticated,
  theme,
  accentColor,
  syncStatus,
  suppressEscape = false,
  onClose,
  onSelectTheme,
  onSelectAccentColor,
  onForceSyncPreferences,
  onRequireUpgrade,
  sampleProviderRef,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const hasUltraLight = hasTierAccess(userPlan, 'ultra_light');

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (suppressEscape) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (suppressEscape) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, anchorRef, suppressEscape, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.12 } }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed top-[58px] right-2.5 sm:right-4 md:top-[64px] z-50 w-[276px] max-w-[calc(100vw-1.25rem)]"
          style={{ transformOrigin: 'top right' }}
        >
          <LiquidGlass
            variant="popup"
            morphStrength="subtle"
            sampleProviderRef={sampleProviderRef}
            role="dialog"
            aria-label="Tema e colore interfaccia"
            data-testid="theme-popover"
            className="rounded-[18px] p-3 text-slate-900 dark:text-slate-50 shadow-xl"
          >
            {/* 5 Themes */}
            <p className="px-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Tema editor
            </p>
            <div className="space-y-0.5">
              {EDITOR_THEMES.map((t) => {
                const locked = t.premium && !hasUltraLight;
                const selected = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`theme-option-${t.id}`}
                    aria-pressed={selected}
                    onClick={() => {
                      if (locked) {
                        onRequireUpgrade('themes');
                        return;
                      }
                      onSelectTheme(t.id);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left transition-colors ${
                      selected
                        ? 'bg-slate-900/[0.08] dark:bg-white/[0.12] font-semibold'
                        : 'hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg shrink-0 flex items-center justify-center border"
                      style={{
                        backgroundColor: t.previewBg,
                        borderColor: t.previewBorder,
                      }}
                      aria-hidden="true"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: t.previewAccent }}
                      />
                    </span>
                    <span className="min-w-0 flex-1 text-xs text-slate-900 dark:text-white truncate">
                      {t.label}
                    </span>
                    {locked ? (
                      <Lock
                        className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0"
                        aria-label="Richiede Ultra Light"
                      />
                    ) : selected ? (
                      <Check
                        className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Accent Color Dots */}
            <div className="mt-2.5 pt-2.5 border-t border-slate-900/10 dark:border-white/10">
              <div className="flex items-center justify-between px-1.5 mb-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Colore d&apos;accento
                </span>
                {!hasUltraLight && (
                  <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 px-1">
                {ACCENT_PRESETS.map((preset) => {
                  const selected =
                    accentColor.toUpperCase() === preset.hex.toUpperCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      aria-label={preset.label}
                      title={preset.label}
                      data-testid={`accent-preset-${preset.hex.slice(1)}`}
                      onClick={() => {
                        if (!hasUltraLight) {
                          onRequireUpgrade('themes');
                          return;
                        }
                        onSelectAccentColor(preset.hex);
                      }}
                      style={{ backgroundColor: preset.hex }}
                      className={`w-6 h-6 rounded-full transition-transform flex items-center justify-center text-white shrink-0 ${
                        selected
                          ? 'ring-2 ring-offset-1 ring-slate-900/50 dark:ring-white/80 scale-110'
                          : 'ring-1 ring-black/15 hover:scale-105'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
                <label
                  title="Colore personalizzato"
                  className="w-6 h-6 rounded-full border border-dashed border-slate-400 dark:border-slate-500 flex items-center justify-center overflow-hidden cursor-pointer shrink-0 hover:scale-105 transition-transform"
                >
                  <input
                    type="color"
                    aria-label="Colore accento personalizzato"
                    value={accentColor}
                    onChange={(e) => {
                      if (!hasUltraLight) {
                        onRequireUpgrade('themes');
                        return;
                      }
                      onSelectAccentColor(e.target.value);
                    }}
                    className="w-8 h-8 -m-1 border-0 bg-transparent cursor-pointer p-0"
                  />
                </label>
              </div>
            </div>

            {/* Preferences Sync Status */}
            <div className="mt-2.5 pt-2.5 border-t border-slate-900/10 dark:border-white/10 px-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Cloud
                  className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {hasUltraLight && isAuthenticated
                    ? syncStatus === 'saving'
                      ? 'Salvataggio...'
                      : syncStatus === 'error'
                        ? 'Solo in locale'
                        : 'Sincronizzato'
                    : hasUltraLight
                      ? 'Accedi per sync'
                      : 'Sync · Ultra Light'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!hasUltraLight) {
                    onRequireUpgrade('preferences_sync');
                    return;
                  }
                  onForceSyncPreferences();
                }}
                className="text-[11px] font-semibold text-[var(--accent-blue)] hover:underline whitespace-nowrap shrink-0"
              >
                {hasUltraLight ? 'Aggiorna' : 'Scopri'}
              </button>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
