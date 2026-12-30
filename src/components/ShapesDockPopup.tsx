import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Circle, Minus, Square } from 'lucide-react';
import type { EditorTool } from '../types/pdf';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

export type ShapeTool = 'rect' | 'circle' | 'line' | 'arrow';

const SHAPE_OPTIONS: Array<{
  id: ShapeTool;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'rect', label: 'Rettangolo', subtitle: 'Riquadro', icon: Square },
  { id: 'circle', label: 'Ellisse', subtitle: 'Cerchio o ovale', icon: Circle },
  { id: 'line', label: 'Linea', subtitle: 'Linea dritta', icon: Minus },
  { id: 'arrow', label: 'Freccia', subtitle: 'Con punta', icon: ArrowUpRight },
];

interface ShapesDockPopupProps {
  open: boolean;
  activeTool: EditorTool;
  color: string;
  onSelectShape: (shape: ShapeTool) => void;
  onPointerEnterPopup?: () => void;
  onPointerLeavePopup?: () => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

export const ShapesDockPopup: React.FC<ShapesDockPopupProps> = ({
  open,
  activeTool,
  color,
  onSelectShape,
  onPointerEnterPopup,
  onPointerLeavePopup,
  sampleProviderRef,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          onPointerEnter={onPointerEnterPopup}
          onPointerLeave={onPointerLeavePopup}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          className="fixed bottom-[82px] sm:bottom-[92px] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-end justify-center max-w-[calc(100vw-1rem)]"
        >
          <LiquidGlass
            variant="popup"
            morphStrength="medium"
            sampleProviderRef={sampleProviderRef}
            initial={{
              opacity: 0,
              scale: 0.92,
              y: 12,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              scale: 0.95,
              y: 8,
              transition: { duration: 0.14, ease: [0.16, 1, 0.3, 1] },
            }}
            transition={{ type: 'spring', stiffness: 400, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="pointer-events-auto w-[300px] sm:w-[348px] rounded-[18px] p-2.5 text-slate-900 dark:text-slate-50"
            role="dialog"
            aria-label="Scegli una forma"
          >
            <p className="px-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              Inserisci una forma
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {SHAPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = activeTool === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectShape(opt.id)}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-[#0066e0] text-white'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-white/20 border-white/25 text-white'
                          : 'bg-white dark:bg-slate-900/60 border-slate-900/10 dark:border-white/15'
                      }`}
                    >
                      <Icon
                        className="w-4 h-4"
                        style={active ? undefined : { color }}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold leading-tight truncate">
                        {opt.label}
                      </span>
                      <span
                        className={`block text-[10px] leading-tight mt-0.5 truncate ${
                          active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {opt.subtitle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
