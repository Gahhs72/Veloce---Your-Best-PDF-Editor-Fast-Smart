import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Lock, Plus, Save, X } from 'lucide-react';
import {
  MAX_CUSTOM_STAMPS,
  hasTierAccess,
  type UltraLightFeatureId,
} from '../lib/planPermissions';
import type { UserPlanId } from '../lib/authHelpers';
import {
  QUICK_STAMP_PRESETS,
  formatStampDateIt,
  type CustomStampConfig,
  type StampShape,
} from '../lib/ultraLightFeatures';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

const STAMP_COLORS = ['#059669', '#DC2626', '#0066E0', '#475569', '#D97706', '#7C3AED'];

interface StampsDockPopupProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  userPlan: UserPlanId;
  customStamps: CustomStampConfig[];
  suppressEscape?: boolean;
  onClose: () => void;
  onApplyStamp: (stamp: Omit<CustomStampConfig, 'createdAtMs'>) => void;
  onSaveCustomStamp: (stamp: Omit<CustomStampConfig, 'id' | 'createdAtMs'>) => void;
  onDeleteCustomStamp: (id: string) => void;
  onRequireUpgrade: (featureId: UltraLightFeatureId) => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const StampsDockPopup: React.FC<StampsDockPopupProps> = ({
  open,
  anchorRef,
  userPlan,
  customStamps,
  suppressEscape = false,
  onClose,
  onApplyStamp,
  onSaveCustomStamp,
  onDeleteCustomStamp,
  onRequireUpgrade,
  sampleProviderRef,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [stampText, setStampText] = useState('VERIFICATO');
  const [stampColor, setStampColor] = useState('#059669');
  const [stampShape, setStampShape] = useState<StampShape>('rect');
  const [stampIncludeDate, setStampIncludeDate] = useState(true);

  const hasUltraLight = hasTierAccess(userPlan, 'ultra_light');
  const todayPreview = formatStampDateIt();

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
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          className="fixed bottom-[76px] sm:bottom-[84px] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-end justify-center max-w-[calc(100vw-1rem)]"
        >
          <LiquidGlass
            variant="popup"
            morphStrength="medium"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{
              opacity: 0,
              scale: 0.96,
              y: 8,
              transition: { duration: 0.12, ease: [0.16, 1, 0.3, 1] },
            }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: 'bottom center' }}
            role="dialog"
            aria-label="Timbri rapidi e personalizzati"
            data-testid="stamps-dock-popup"
            className="pointer-events-auto w-[320px] sm:w-[356px] max-h-[65svh] overflow-y-auto glass-scroll rounded-[18px] p-3 text-slate-900 dark:text-slate-50 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 px-1 mb-2">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Timbri rapidi
              </p>
              {!hasUltraLight && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Ultra Light
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {QUICK_STAMP_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`quick-stamp-${preset.id}`}
                  onClick={() => {
                    if (!hasUltraLight) {
                      onRequireUpgrade('stamps');
                      return;
                    }
                    onApplyStamp(preset);
                    onClose();
                  }}
                  className="rounded-xl p-2 border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] hover:border-[var(--accent-blue)]/55 transition-colors flex flex-col items-center justify-center gap-0.5 min-h-[54px]"
                >
                  <span
                    style={{ color: preset.color, borderColor: preset.color }}
                    className={`text-[10px] font-extrabold tracking-wide border-[1.5px] px-1.5 py-0.5 text-center leading-tight ${
                      preset.shape === 'circle' ? 'rounded-full px-2 py-1' : 'rounded'
                    }`}
                  >
                    {preset.text}
                  </span>
                  {preset.includeDate && (
                    <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {todayPreview}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {customStamps.length > 0 && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-900/10 dark:border-white/10">
                <p className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  I tuoi timbri ({customStamps.length}/{MAX_CUSTOM_STAMPS})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {customStamps.map((s) => (
                    <div key={s.id} className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          if (!hasUltraLight) {
                            onRequireUpgrade('stamps');
                            return;
                          }
                          onApplyStamp(s);
                          onClose();
                        }}
                        className="w-full rounded-xl p-2 border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] hover:border-[var(--accent-blue)]/55 transition-colors flex flex-col items-center justify-center gap-0.5 min-h-[52px]"
                      >
                        <span
                          style={{ color: s.color, borderColor: s.color }}
                          className={`text-[10px] font-extrabold tracking-wide border-[1.5px] px-1.5 py-0.5 text-center leading-tight ${
                            s.shape === 'circle' ? 'rounded-full px-2 py-1' : 'rounded'
                          }`}
                        >
                          {s.text}
                        </span>
                        {s.includeDate && (
                          <span className="text-[9.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {todayPreview}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomStamp(s.id)}
                        aria-label={`Elimina timbro ${s.text}`}
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible compact custom stamp creator */}
            <div className="mt-2.5 pt-2 border-t border-slate-900/10 dark:border-white/10">
              <button
                type="button"
                data-testid="toggle-custom-stamp-creator"
                onClick={() => setCreatorOpen((v) => !v)}
                aria-expanded={creatorOpen}
                className="w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[var(--accent-blue)]" />
                  Crea timbro personalizzato
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    creatorOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {creatorOpen && (
                <div className="mt-2 space-y-2.5 px-1">
                  <input
                    type="text"
                    maxLength={28}
                    value={stampText}
                    onChange={(e) => setStampText(e.target.value)}
                    placeholder="Es. VERIFICATO"
                    aria-label="Testo del timbro"
                    className="w-full h-9 rounded-lg px-2.5 text-xs font-semibold uppercase bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {STAMP_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Colore ${c}`}
                          onClick={() => setStampColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-5 h-5 rounded-full shrink-0 ${
                            stampColor === c
                              ? 'ring-2 ring-offset-1 ring-slate-700 dark:ring-white scale-110'
                              : 'ring-1 ring-black/15'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08]">
                      {(['rect', 'circle'] as const).map((shape) => (
                        <button
                          key={shape}
                          type="button"
                          onClick={() => setStampShape(shape)}
                          className={`px-2 py-1 rounded-md text-[10.5px] font-semibold transition-colors ${
                            stampShape === shape
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {shape === 'rect' ? 'Rett.' : 'Tondo'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={stampIncludeDate}
                      onChange={(e) => setStampIncludeDate(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-[var(--accent-blue)]"
                    />
                    <span>Includi data odierna ({todayPreview})</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!stampText.trim() || customStamps.length >= MAX_CUSTOM_STAMPS}
                      onClick={() => {
                        if (!hasUltraLight) {
                          onRequireUpgrade('stamps');
                          return;
                        }
                        const text = stampText.trim();
                        if (!text) return;
                        onSaveCustomStamp({
                          text: text.toUpperCase(),
                          color: stampColor,
                          shape: stampShape,
                          includeDate: stampIncludeDate,
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-900/12 dark:border-white/14 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-45"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Salva
                    </button>
                    <button
                      type="button"
                      data-testid="apply-custom-stamp-btn"
                      disabled={!stampText.trim()}
                      onClick={() => {
                        if (!hasUltraLight) {
                          onRequireUpgrade('stamps');
                          return;
                        }
                        const text = stampText.trim();
                        if (!text) return;
                        onApplyStamp({
                          id: `custom-${Date.now()}`,
                          text: text.toUpperCase(),
                          color: stampColor,
                          shape: stampShape,
                          includeDate: stampIncludeDate,
                        });
                        onClose();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                    >
                      Applica sul foglio
                    </button>
                  </div>
                </div>
              )}
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
