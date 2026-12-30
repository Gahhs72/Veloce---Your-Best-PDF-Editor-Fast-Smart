import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Palette, PenLine, Square } from 'lucide-react';
import type { HighlightMode } from '../types/pdf';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

export const HIGHLIGHT_PRESET_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#FDE047', label: 'Giallo sole' },
  { hex: '#A3E635', label: 'Lime' },
  { hex: '#4ADE80', label: 'Verde menta' },
  { hex: '#2DD4BF', label: 'Turchese' },
  { hex: '#38BDF8', label: 'Azzurro cielo' },
  { hex: '#60A5FA', label: 'Blu elettrico' },
  { hex: '#A78BFA', label: 'Lavanda' },
  { hex: '#F472B6', label: 'Rosa' },
  { hex: '#FB7185', label: 'Corallo' },
  { hex: '#FBBF24', label: 'Ambra' },
];

function hsvToHex(hDeg: number, s: number, v: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const c = v * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h >= 0 && h < 1) {
    r = c;
    g = x;
  } else if (h < 2) {
    r = x;
    g = c;
  } else if (h < 3) {
    g = c;
    b = x;
  } else if (h < 4) {
    g = x;
    b = c;
  } else if (h < 5) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 52, s: 0.72, v: 0.99 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

interface RgbColorWheelProps {
  color: string;
  onChange: (hex: string) => void;
}

const RgbColorWheel: React.FC<RgbColorWheelProps> = ({ color, onChange }) => {
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const hsv = hexToHsv(color);
  const [valueBrightness, setValueBrightness] = useState<number>(() =>
    Math.max(0.2, hsv.v)
  );

  // Sync external color brightness when presets are clicked
  useEffect(() => {
    const nextHsv = hexToHsv(color);
    if (nextHsv.s > 0.05 || nextHsv.v > 0.05) {
      setValueBrightness(Math.max(0.15, nextHsv.v));
    }
  }, [color]);

  // Draw authentic HSV RGB color wheel
  useEffect(() => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const size = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 2;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        const idx = (y * size + x) * 4;
        if (dist <= radius) {
          const sat = dist / radius;
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (angle < 0) angle += 360;
          const hex = hsvToHex(angle, sat, valueBrightness);
          data[idx] = parseInt(hex.slice(1, 3), 16);
          data[idx + 1] = parseInt(hex.slice(3, 5), 16);
          data[idx + 2] = parseInt(hex.slice(5, 7), 16);
          // Smooth anti-aliased outer edge
          const edgeAlpha = dist > radius - 1.2 ? Math.max(0, (radius - dist) / 1.2) : 1;
          data[idx + 3] = Math.round(edgeAlpha * 255);
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }, [valueBrightness]);

  const pickFromPointer = (clientX: number, clientY: number) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.min(radius, Math.hypot(dx, dy));
    const sat = Math.max(0, Math.min(1, dist / Math.max(1, radius)));
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    onChange(hsvToHex(angle, sat, valueBrightness));
  };

  // Reticle position matching current color
  const radAngle = (hsv.h * Math.PI) / 180;
  const reticleR = hsv.s * 54;
  const reticleX = 64 + Math.cos(radAngle) * reticleR;
  const reticleY = 64 + Math.sin(radAngle) * reticleR;

  return (
    <div className="flex items-center gap-3">
      <div className="relative w-[128px] h-[128px] shrink-0 select-none">
        <canvas
          ref={wheelCanvasRef}
          width={128}
          height={128}
          aria-label="Ruota dei colori"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            pickFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) pickFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          className="w-[128px] h-[128px] rounded-full cursor-crosshair touch-none shadow-inner ring-1 ring-black/10 dark:ring-white/20"
        />
        <span
          style={{
            left: `${reticleX}px`,
            top: `${reticleY}px`,
            backgroundColor: color,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_1px_5px_rgba(0,0,0,0.45)]"
        />
      </div>

      <div className="flex-1 min-w-0 space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Luminosità
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {Math.round(valueBrightness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.02}
            value={valueBrightness}
            aria-label="Luminosità colore"
            onChange={(e) => {
              const v = Number(e.target.value);
              setValueBrightness(v);
              onChange(hsvToHex(hsv.h, hsv.s, v));
            }}
            className="w-full accent-blue-600"
          />
        </div>

        <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-white/10 border border-slate-900/10 dark:border-white/15 cursor-pointer hover:bg-white/80 dark:hover:bg-white/15 transition-colors">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
            <Palette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-code uppercase">{color}</span>
          </span>
          <input
            type="color"
            value={color}
            aria-label="Scegli qualsiasi colore"
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="w-5 h-5 rounded-md border-0 p-0 bg-transparent cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};

interface HighlightDockPopupProps {
  open: boolean;
  highlightMode: HighlightMode;
  highlightColor: string;
  highlightStrokeWidth: number;
  onSelectMode: (mode: HighlightMode) => void;
  onChangeColor: (hex: string) => void;
  onChangeStrokeWidth: (width: number) => void;
  onPointerEnterPopup: () => void;
  onPointerLeavePopup: () => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

const MODE_OPTIONS: Array<{
  id: HighlightMode;
  label: string;
  subtitle: string;
}> = [
  { id: 'square', label: 'Riquadro quadrato', subtitle: 'Angoli dritti' },
  { id: 'rounded', label: 'Riquadro rotondo', subtitle: 'Angoli morbidi' },
  { id: 'freehand', label: 'Mano libera', subtitle: 'Tratto libero e colori' },
];

export const HighlightDockPopup: React.FC<HighlightDockPopupProps> = ({
  open,
  highlightMode,
  highlightColor,
  highlightStrokeWidth,
  onSelectMode,
  onChangeColor,
  onChangeStrokeWidth,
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
          exit={{ opacity: 0, transition: { duration: 0.16 } }}
          className="fixed bottom-[76px] sm:bottom-[84px] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-end justify-center max-w-[calc(100vw-1rem)]"
        >
          <motion.div
            layout
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="flex flex-col sm:flex-row items-center sm:items-end gap-2.5 pointer-events-none"
          >
            {/* Popup 1: Detaches softly upward from the Liquid Glass dock */}
            <LiquidGlass
              layout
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
              className="pointer-events-auto w-[232px] rounded-[18px] p-2.5 text-slate-900 dark:text-slate-50"
              role="dialog"
              aria-label="Modalità evidenziatore"
            >
              <p className="relative z-10 px-2 pt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                Come evidenziare
              </p>

              <div className="relative z-10 space-y-1">
                {MODE_OPTIONS.map((opt) => {
                  const active = highlightMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectMode(opt.id)}
                      aria-pressed={active}
                      className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-2xl text-left transition-colors z-10 ${
                        active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="highlight-mode-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                          className="absolute inset-0 rounded-2xl bg-white/85 dark:bg-white/15 shadow-sm ring-1 ring-blue-500/35 -z-10"
                        />
                      )}
                      <span
                        className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border border-slate-900/10 dark:border-white/15"
                        style={{ backgroundColor: `${highlightColor}55` }}
                      >
                        {opt.id === 'square' ? (
                          <Square className="w-3.5 h-3.5 text-slate-900 dark:text-white" />
                        ) : opt.id === 'rounded' ? (
                          <span className="w-4 h-2.5 rounded-full border-2 border-slate-900 dark:border-white inline-block" />
                        ) : (
                          <PenLine className="w-3.5 h-3.5 text-slate-900 dark:text-white" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold leading-tight truncate">
                          {opt.label}
                        </span>
                        <span className="block text-[10px] text-slate-600 dark:text-slate-300 leading-tight mt-0.5 truncate">
                          {opt.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </LiquidGlass>

            {/* Popup 2: Duplicates softly to the right when 'Mano Libera' is selected */}
            <AnimatePresence>
              {highlightMode === 'freehand' && (
                <LiquidGlass
                  key="freehand-colors-popup"
                  layout
                  variant="popup"
                  morphStrength="medium"
                  sampleProviderRef={sampleProviderRef}
                  initial={{
                    opacity: 0,
                    x: -16,
                    scale: 0.94,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    x: -10,
                    scale: 0.95,
                    transition: { duration: 0.14, ease: [0.16, 1, 0.3, 1] },
                  }}
                  transition={{ type: 'spring', stiffness: 390, damping: 32, mass: 0.72 }}
                  style={{ transformOrigin: 'left bottom' }}
                  className="pointer-events-auto w-[296px] rounded-[18px] p-3.5 text-slate-900 dark:text-slate-50 space-y-3"
                  role="dialog"
                  aria-label="Colori e tratto mano libera"
                >
                  {/* 10 Preset Colors */}
                  <div className="relative z-10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Colori rapidi
                      </span>
                      <span
                        className="w-4 h-4 rounded-full ring-1 ring-black/15"
                        style={{ backgroundColor: highlightColor }}
                      />
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {HIGHLIGHT_PRESET_COLORS.map((preset) => {
                        const active =
                          highlightColor.toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.label}
                            aria-label={`Colore ${preset.label}`}
                            onClick={() => onChangeColor(preset.hex)}
                            style={{ backgroundColor: preset.hex }}
                            className={`w-7 h-7 mx-auto rounded-full transition-transform ${
                              active
                                ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-[#161b22] scale-105'
                                : 'ring-1 ring-black/15 dark:ring-white/20 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Color Wheel (All Colors) */}
                  <div className="relative z-10 pt-2 border-t border-slate-900/10 dark:border-white/15">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-200 mb-2">
                      Scegli un colore
                    </p>
                    <RgbColorWheel color={highlightColor} onChange={onChangeColor} />
                  </div>

                  {/* Stroke Width */}
                  <div className="relative z-10 pt-2 border-t border-slate-900/10 dark:border-white/15">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Spessore tratto
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-200">
                        {highlightStrokeWidth}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-white/60 dark:bg-white/10 flex items-center justify-center shrink-0">
                        <span
                          style={{
                            width: `${Math.max(4, Math.min(26, highlightStrokeWidth * 0.65))}px`,
                            height: `${Math.max(4, Math.min(26, highlightStrokeWidth * 0.65))}px`,
                            backgroundColor: highlightColor,
                          }}
                          className="rounded-full transition-all"
                        />
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={42}
                        step={1}
                        value={highlightStrokeWidth}
                        aria-label="Grandezza tratto evidenziatore"
                        onChange={(e) => onChangeStrokeWidth(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>
                </LiquidGlass>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
