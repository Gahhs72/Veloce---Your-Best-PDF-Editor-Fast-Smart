import React, { useEffect, useRef } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';

export interface MapSampleProvider {
  sampleRectColor: (
    rect: DOMRect
  ) => { r: number; g: number; b: number; accent: [number, number, number] } | null;
}

export type LiquidGlassVariant = 'panel' | 'dock' | 'popup';

interface LiquidGlassProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  className?: string;
  variant?: LiquidGlassVariant;
  interactive?: boolean;
  adaptiveSampling?: boolean;
  sampleProviderRef?: React.RefObject<MapSampleProvider | null>;
  morphStrength?: 'subtle' | 'medium';
}

const VARIANT_CLASS: Record<LiquidGlassVariant, string> = {
  panel: '',
  dock: 'liquid-glass-dock',
  popup: 'liquid-glass-popup',
};

export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  children,
  className = '',
  variant = 'panel',
  interactive = false,
  adaptiveSampling = true,
  sampleProviderRef,
  morphStrength = 'subtle',
  onPointerMove,
  onPointerLeave,
  ...rest
}) => {
  const elRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ mx: 30, my: 14, tx: 0, ty: 0 });
  const currentRef = useRef({ mx: 30, my: 14, tx: 0, ty: 0 });
  const lastWrittenRef = useRef({ mx: -1, my: -1, tx: 99, ty: 99 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    // Shared global light field: neighboring glass edges glint softly as cursor moves anywhere
    const handleGlobalPointer = (e: PointerEvent) => {
      const el = elRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const rawPx = ((e.clientX - rect.left) / rect.width) * 100;
      const rawPy = ((e.clientY - rect.top) / rect.height) * 100;
      // Softly clamp outside the panel so edge rims still catch directional sunlight
      targetRef.current.mx = Math.max(-18, Math.min(118, rawPx));
      targetRef.current.my = Math.max(-18, Math.min(118, rawPy));
    };

    window.addEventListener('pointermove', handleGlobalPointer, { passive: true });

    let active = true;
    let lastSampleTime = 0;

    const tick = (now: number) => {
      if (!active) return;
      const el = elRef.current;
      if (el) {
        const cur = currentRef.current;
        const tgt = targetRef.current;
        const last = lastWrittenRef.current;

        cur.mx += (tgt.mx - cur.mx) * 0.14;
        cur.my += (tgt.my - cur.my) * 0.14;
        cur.tx += (tgt.tx - cur.tx) * 0.14;
        cur.ty += (tgt.ty - cur.ty) * 0.14;

        if (Math.abs(cur.mx - last.mx) > 0.08 || Math.abs(cur.my - last.my) > 0.08) {
          last.mx = cur.mx;
          last.my = cur.my;
          el.style.setProperty('--mx', `${cur.mx.toFixed(1)}%`);
          el.style.setProperty('--my', `${cur.my.toFixed(1)}%`);
        }

        if (Math.abs(cur.tx - last.tx) > 0.02 || Math.abs(cur.ty - last.ty) > 0.02) {
          last.tx = cur.tx;
          last.ty = cur.ty;
          el.style.setProperty('--tilt-x', `${cur.tx.toFixed(2)}deg`);
          el.style.setProperty('--tilt-y', `${cur.ty.toFixed(2)}deg`);
        }

        // Adaptively absorb underlying ambient canvas colors so glass refracts its environment
        if (adaptiveSampling && sampleProviderRef?.current && now - lastSampleTime > 200) {
          lastSampleTime = now;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const sample = sampleProviderRef.current.sampleRectColor(rect);
            if (sample) {
              const isDark = document.documentElement.classList.contains('dark');
              const baseR = isDark ? 22 : 255;
              const baseG = isDark ? 27 : 255;
              const baseB = isDark ? 34 : 255;
              const blend = isDark ? 0.14 : 0.12;
              const r = Math.round(baseR * (1 - blend) + sample.r * blend);
              const g = Math.round(baseG * (1 - blend) + sample.g * blend);
              const b = Math.round(baseB * (1 - blend) + sample.b * blend);
              el.style.setProperty('--glass-tint-r', String(r));
              el.style.setProperty('--glass-tint-g', String(g));
              el.style.setProperty('--glass-tint-b', String(b));
              el.style.setProperty(
                '--glass-accent-rgb',
                `${sample.accent[0]}, ${sample.accent[1]}, ${sample.accent[2]}`
              );
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      active = false;
      window.removeEventListener('pointermove', handleGlobalPointer);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [adaptiveSampling, sampleProviderRef]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = elRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(100, ((e.clientX - rect.left) / (rect.width || 1)) * 100));
      const py = Math.max(0, Math.min(100, ((e.clientY - rect.top) / (rect.height || 1)) * 100));
      targetRef.current.mx = px;
      targetRef.current.my = py;

      if (interactive) {
        const normX = (px - 50) / 50;
        const normY = (py - 50) / 50;
        const maxTilt = morphStrength === 'medium' ? 0.7 : 0.25;
        targetRef.current.ty = normX * maxTilt;
        targetRef.current.tx = -normY * maxTilt;
      }
    }
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    targetRef.current.tx = 0;
    targetRef.current.ty = 0;
    onPointerLeave?.(e);
  };

  const variantClass = VARIANT_CLASS[variant];

  return (
    <motion.div
      ref={elRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      whileHover={
        interactive
          ? {
              scale: morphStrength === 'medium' ? 1.018 : 1.006,
              transition: { type: 'spring', stiffness: 360, damping: 24 },
            }
          : undefined
      }
      whileTap={
        interactive
          ? {
              scale: 0.988,
              transition: { type: 'spring', stiffness: 460, damping: 28 },
            }
          : undefined
      }
      className={`liquid-glass-surface ${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  );
};
