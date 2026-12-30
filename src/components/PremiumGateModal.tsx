import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import {
  PREMIUM_FEATURES,
  getTierLabel,
  type PremiumFeatureId,
} from '../lib/planPermissions';
import { getPlanById } from '../config/premiumCatalog';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface PremiumGateModalProps {
  featureId: PremiumFeatureId | null;
  onClose: () => void;
  onGoToStore: () => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const PremiumGateModal: React.FC<PremiumGateModalProps> = ({
  featureId,
  onClose,
  onGoToStore,
  sampleProviderRef,
}) => {
  const meta = featureId ? PREMIUM_FEATURES[featureId] : null;
  const planMeta = meta ? getPlanById(meta.minTier) : null;

  useEffect(() => {
    if (!featureId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [featureId, onClose]);

  return (
    <AnimatePresence>
      {meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-sm"
        >
          <LiquidGlass
            variant="popup"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Funzione ${getTierLabel(meta.minTier)}`}
            data-testid="premium-gate-modal"
            className="w-full max-w-md rounded-[20px] p-6 text-slate-900 dark:text-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/12 dark:bg-sky-400/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi avviso"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-4 text-xs font-semibold tracking-wide text-sky-600 dark:text-sky-300">
              Incluso in {getTierLabel(meta.minTier)}
              {planMeta ? ` (${planMeta.billing.monthly.formattedPrice}/mese o Pass 30 giorni)` : ''}
              {meta.minTier !== 'luminous' ? ' e piani superiori' : ''}
            </p>
            <h2 className="mt-1 text-lg font-display font-semibold text-slate-900 dark:text-white leading-snug">
              {meta.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {meta.description}
            </p>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Tutti gli strumenti base dell&apos;editor restano gratuiti per sempre e utilizzabili senza account.
            </p>

            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] text-slate-800 dark:text-slate-100 transition-colors"
              >
                Continua gratis
              </button>
              <a
                href="/store"
                data-testid="premium-gate-store-link"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                  onGoToStore();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white transition-colors"
              >
                <span>Scopri {getTierLabel(meta.minTier)}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
