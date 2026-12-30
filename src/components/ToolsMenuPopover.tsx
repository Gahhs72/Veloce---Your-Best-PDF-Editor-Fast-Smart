import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Droplets,
  Eraser,
  FileStack,
  Files,
  GitCompare,
  Lock,
  Minimize2,
  ScanText,
  Scissors,
  Workflow,
} from 'lucide-react';
import {
  hasTierAccess,
  type BrightFeatureId,
  type LuminousFeatureId,
} from '../lib/planPermissions';
import type { UserPlanId } from '../lib/authHelpers';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface ToolsMenuPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  userPlan: UserPlanId;
  hasOpenPdf: boolean;
  suppressEscape?: boolean;
  onClose: () => void;
  onMergePdf: () => void;
  onSelectBrightTool: (tool: BrightFeatureId) => void;
  onSelectLuminousTool: (tool: LuminousFeatureId) => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

const BRIGHT_MENU_ITEMS: Array<{
  id: BrightFeatureId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'watermark',
    label: 'Filigrana personalizzata',
    desc: 'Testo o logo su tutte le pagine',
    icon: Droplets,
  },
  {
    id: 'compress_pdf',
    label: 'Comprimi PDF',
    desc: 'Leggera, Bilanciata o Massima',
    icon: Minimize2,
  },
  {
    id: 'convert_pdf',
    label: 'Converti PDF',
    desc: 'PDF ↔ Immagini o Testo (.txt)',
    icon: ArrowLeftRight,
  },
  {
    id: 'organize_pages',
    label: 'Dividi e numera pagine',
    desc: 'Estrai intervalli, ZIP o numeri',
    icon: Scissors,
  },
  {
    id: 'batch_pdf',
    label: 'Elaborazione multipla',
    desc: 'Filigrana o comprimi più PDF',
    icon: Files,
  },
];

const LUMINOUS_MENU_ITEMS: Array<{
  id: LuminousFeatureId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ocr_pdf',
    label: 'OCR avanzato (Testo ricercabile)',
    desc: 'Riconosci testo ed esporta PDF ricercabile',
    icon: ScanText,
  },
  {
    id: 'compare_pdf',
    label: 'Confronto tra due PDF',
    desc: 'Affiancato, differenze visive e testo',
    icon: GitCompare,
  },
  {
    id: 'blank_pages',
    label: 'Rileva e rimuovi pagine vuote',
    desc: 'Analisi automatica e pulizia pagine',
    icon: Eraser,
  },
  {
    id: 'automations',
    label: 'Automazioni e flusso multi-documento',
    desc: 'Concatena azioni su singolo o più PDF',
    icon: Workflow,
  },
];

export const ToolsMenuPopover: React.FC<ToolsMenuPopoverProps> = ({
  open,
  anchorRef,
  userPlan,
  hasOpenPdf,
  suppressEscape = false,
  onClose,
  onMergePdf,
  onSelectBrightTool,
  onSelectLuminousTool,
  sampleProviderRef,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const hasBright = hasTierAccess(userPlan, 'bright');
  const hasLuminous = hasTierAccess(userPlan, 'luminous');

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
          className="fixed top-[58px] left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-24 md:top-[64px] z-50 w-[344px] max-w-[calc(100vw-1.25rem)] pointer-events-auto"
          style={{ transformOrigin: 'top center' }}
        >
          <LiquidGlass
            variant="popup"
            morphStrength="subtle"
            sampleProviderRef={sampleProviderRef}
            role="menu"
            aria-label="Strumenti PDF"
            data-testid="tools-menu-popover"
            className="rounded-[18px] p-2.5 max-h-[calc(100svh-80px)] overflow-y-auto glass-scroll text-slate-900 dark:text-slate-50 shadow-xl"
          >
            {/* Free tool */}
            <button
              type="button"
              role="menuitem"
              data-testid="tool-item-merge"
              onClick={() => {
                onClose();
                onMergePdf();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <FileStack className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    Unisci PDF
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                    Gratuito
                  </span>
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {hasOpenPdf
                    ? 'Aggiungi pagine al documento aperto'
                    : 'Apri un PDF per unirne un altro'}
                </span>
              </span>
            </button>

            <div className="my-2 border-t border-slate-900/10 dark:border-white/10" />

            <p className="px-2.5 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Strumenti avanzati · Piano Bright
            </p>

            <div className="space-y-0.5">
              {BRIGHT_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    data-testid={`tool-item-${item.id}`}
                    onClick={() => {
                      onClose();
                      onSelectBrightTool(item.id);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-blue-400/15 text-[#0066E0] dark:text-blue-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0066E0] dark:text-blue-300 whitespace-nowrap shrink-0">
                          {!hasBright && (
                            <Lock className="w-3 h-3 opacity-80" aria-hidden="true" />
                          )}
                          Bright
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="my-2 border-t border-slate-900/10 dark:border-white/10" />

            <p className="px-2.5 pb-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
              Strumenti Luminous
            </p>

            <div className="space-y-0.5">
              {LUMINOUS_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    data-testid={`tool-item-${item.id}`}
                    onClick={() => {
                      onClose();
                      onSelectLuminousTool(item.id);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-violet-600/10 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 whitespace-nowrap shrink-0">
                          {!hasLuminous && (
                            <Lock className="w-3 h-3 opacity-80" aria-hidden="true" />
                          )}
                          Luminous
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.desc}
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
