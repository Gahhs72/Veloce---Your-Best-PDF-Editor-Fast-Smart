import React from 'react';
import { AnimatePresence } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { EditorToast } from '../types/pdf';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface LiveToastProps {
  toast: EditorToast | null;
  onDismiss: () => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const LiveNotificationToast: React.FC<LiveToastProps> = ({
  toast,
  onDismiss,
  sampleProviderRef,
}) => {
  return (
    <div className="fixed top-[72px] sm:top-[82px] left-1/2 -translate-x-1/2 z-50 pointer-events-none max-w-sm w-[calc(100vw-2rem)]">
      <AnimatePresence mode="popLayout">
        {toast && (
          <LiquidGlass
            key={toast.id}
            layout
            variant="popup"
            interactive
            morphStrength="medium"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto rounded-[16px] p-3.5 text-slate-900 dark:text-slate-50"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.08] text-[#0066e0] dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                {toast.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : toast.kind === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                ) : (
                  <Info className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {toast.title}
                  </p>
                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Chiudi notifica"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed">
                  {toast.message}
                </p>
              </div>
            </div>
          </LiquidGlass>
        )}
      </AnimatePresence>
    </div>
  );
};
